import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, MessageSquareOff, Send, Smile, X } from 'lucide-react';
import { soundFx } from '../utils/audio';
import { usePlatformChatLocked, useInGameChatEnabled } from '../utils/chatPreferences';

export interface InGameChatMessageItem {
  id: string;
  senderId?: string;
  senderName: string;
  text: string;
  timestamp?: number;
}

interface InGameChatBoxProps {
  messages: InGameChatMessageItem[];
  onSendMessage: (text: string) => void;
  myPlayerId?: string;
  myPlayerName?: string;
  isClassic?: boolean;
  gameTitle?: string;
  compactButton?: boolean;
  showLabel?: boolean;
}

export interface PackEmojiItem {
  id: string;
  label: string;
  row2d: number;
  col2d: number;
  row3d: number;
  col3d: number;
}

const EMOJI_PACK_2D_URL = './assets/aistudio/2d_emoji_pack_8ad468eb.png?v=3';
const EMOJI_PACK_3D_URL = './assets/aistudio/3d_emoji_pack_86aac385.png?v=3';

/**
 * Duration (in ms) that a sent emoji or chat message stays visible on screen (2.5 seconds)
 */
const MESSAGE_DISPLAY_DURATION_MS = 2500;

/**
 * 16 Custom Card-Game Emojis mapped to:
 * - Classic 2D Theme: 4x4 grid in `/assets/aistudio/2d_emoji_pack_8ad468eb.png`
 * - Comic 3D Theme:   4x3 grid in `/assets/aistudio/3d_emoji_pack_86aac385.png`
 */
export const CARD_EMOJI_ITEMS: PackEmojiItem[] = [
  { id: 'laugh', label: 'Haha!', row2d: 0, col2d: 0, row3d: 0, col3d: 0 },
  { id: 'cool', label: 'Cool Ace!', row2d: 0, col2d: 1, row3d: 0, col3d: 1 },
  { id: 'shock', label: 'No Way!!', row2d: 0, col2d: 3, row3d: 0, col3d: 2 },
  { id: 'crown', label: 'Royal King!', row2d: 0, col2d: 2, row3d: 0, col3d: 3 },
  { id: 'rofl', label: 'Jackpot Laugh!', row2d: 2, col2d: 0, row3d: 1, col3d: 0 },
  { id: 'angry', label: 'So Mad!', row2d: 1, col2d: 2, row3d: 1, col3d: 1 },
  { id: 'trophy', label: 'Champion!', row2d: 1, col2d: 1, row3d: 1, col3d: 2 },
  { id: 'cry', label: 'Heartbreak!', row2d: 1, col2d: 0, row3d: 1, col3d: 3 },
  { id: 'think', label: 'Thinking...', row2d: 1, col2d: 3, row3d: 2, col3d: 0 },
  { id: 'star', label: 'All In!', row2d: 2, col2d: 2, row3d: 2, col3d: 1 },
  { id: 'secret', label: 'Secret Play', row2d: 2, col2d: 3, row3d: 2, col3d: 2 },
  { id: 'love', label: 'Love This!', row2d: 3, col2d: 3, row3d: 2, col3d: 3 },
  // 4 extra 2D-pack exclusives
  { id: 'heart_spade', label: 'Good Game!', row2d: 2, col2d: 1, row3d: 2, col3d: 3 },
  { id: 'sleep', label: 'Hurry Up!', row2d: 3, col2d: 0, row3d: 2, col3d: 0 },
  { id: 'win', label: 'Big Win!', row2d: 3, col2d: 1, row3d: 1, col3d: 2 },
  { id: 'plead', label: 'Be Gentle!', row2d: 3, col2d: 2, row3d: 0, col3d: 2 },
];

const QUICK_PHRASES = [
  '🔥 Nice Move!',
  '😎 Well Played!',
  '😱 Watch Out!',
  '⚡ Hurry Up!',
  '🏆 Good Game!',
  '🤝 Great Partner!',
];

/**
 * Renders a single cropped emoji sprite from either the 2D Classic Pack (4x4)
 * or the 3D Comic Pack (4x3) with a 100% transparent background.
 */
export const PackEmojiSprite: React.FC<{
  item: PackEmojiItem;
  isClassic: boolean;
  sizeClass?: string;
}> = ({ item, isClassic, sizeClass = 'w-10 h-10' }) => {
  const cols = 4;
  const rows = isClassic ? 4 : 3;
  const col = isClassic ? item.col2d : item.col3d;
  const row = isClassic ? item.row2d : item.row3d;

  const posX = (col / (cols - 1)) * 100;
  const posY = (row / (rows - 1)) * 100;

  return (
    <div
      role="img"
      aria-label={item.label}
      className={`${sizeClass} shrink-0 select-none bg-transparent bg-no-repeat inline-block`}
      style={{
        backgroundImage: `url(${isClassic ? EMOJI_PACK_2D_URL : EMOJI_PACK_3D_URL})`,
        backgroundSize: `${cols * 100}% ${rows * 100}%`,
        backgroundPosition: `${posX}% ${posY}%`,
      }}
    />
  );
};

/**
 * Parses a message string to check if it contains a `[EMOJI:<id>]` token from our 2D/3D pack.
 */
function parseChatMessageContent(text: string): {
  emojiItem: PackEmojiItem | null;
  cleanText: string;
} {
  const match = text.match(/^\[EMOJI:([a-z0-9_]+)\]\s*(.*)$/i);
  if (!match) {
    return { emojiItem: null, cleanText: text };
  }
  const emojiId = match[1];
  const remainder = match[2] || '';
  const found = CARD_EMOJI_ITEMS.find(e => e.id === emojiId) || null;
  return {
    emojiItem: found,
    cleanText: remainder || found?.label || '',
  };
}

const MODERATED_TERMS_REGEX =
  /\b(fuck|shit|bitch|asshole|bastard|dick|cock|pussy|cunt|whore|slut|fag|faggot|nigger|nigga|retard|kys|kill\s*yourself)\b/gi;

function moderateChatText(text: string): string {
  return text.replace(MODERATED_TERMS_REGEX, match => '*'.repeat(match.length));
}

export const InGameChatBox: React.FC<InGameChatBoxProps> = ({
  messages,
  onSendMessage,
  myPlayerId,
  myPlayerName = 'You',
  isClassic = false,
  gameTitle = 'Game Chat',
  compactButton = false,
  showLabel = true,
}) => {
  const [chatEnabled, setChatEnabled] = useInGameChatEnabled();
  const isPlatformChatLocked = usePlatformChatLocked();
  const [isOpen, setIsOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [selectedInlineEmoji, setSelectedInlineEmoji] = useState<PackEmojiItem | null>(null);
  const [showEmojiInsertBar, setShowEmojiInsertBar] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [floatingToast, setFloatingToast] = useState<InGameChatMessageItem | null>(null);

  const lastSeenMessageIdRef = useRef<string | null>(
    messages.length > 0 ? messages[messages.length - 1].id : null
  );
  const isOpenRef = useRef<boolean>(isOpen);
  const chatEnabledRef = useRef<boolean>(chatEnabled);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    chatEnabledRef.current = chatEnabled && !isPlatformChatLocked;
    if (!chatEnabled || isPlatformChatLocked) {
      setFloatingToast(null);
      setUnreadCount(0);
    }
    if (isPlatformChatLocked) {
      setIsOpen(false);
    }
  }, [chatEnabled, isPlatformChatLocked]);

  // In Classic 2D mode show all 16 emojis (4x4); in Comic 3D mode show all 12 3D emojis (4x3)
  const visiblePackEmojis = isClassic
    ? CARD_EMOJI_ITEMS
    : CARD_EMOJI_ITEMS.slice(0, 12);

  // Detect new messages (by ID so capped 30-message buffers still trigger bubbles & bot replies)
  useEffect(() => {
    if (messages.length === 0) {
      lastSeenMessageIdRef.current = null;
      return;
    }
    const newest = messages[messages.length - 1];
    if (newest && newest.id !== lastSeenMessageIdRef.current) {
      const prevIdx = lastSeenMessageIdRef.current
        ? messages.findIndex(m => m.id === lastSeenMessageIdRef.current)
        : -1;
      const addedCount = prevIdx >= 0 ? Math.max(1, messages.length - 1 - prevIdx) : 1;
      lastSeenMessageIdRef.current = newest.id;
      if (!chatEnabledRef.current) {
        return;
      }
      if (!isOpenRef.current) {
        setUnreadCount(c => c + addedCount);
      }
      setFloatingToast(newest);
    }
  }, [messages]);

  // Dedicated 2.5-second auto-dismiss timer for floatingToast (never cancelled by modal open/close!)
  useEffect(() => {
    if (!floatingToast) return;
    const timer = window.setTimeout(() => {
      setFloatingToast(curr => (curr?.id === floatingToast.id ? null : curr));
    }, MESSAGE_DISPLAY_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [floatingToast]);

  // Clear unread badge and scroll to bottom when opened or when a new message arrives while open
  const latestMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;
  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
      setTimeout(() => {
        feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  }, [isOpen, latestMessageId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPlatformChatLocked) return;
    const trimmed = moderateChatText(chatText.trim());
    if (!trimmed && !selectedInlineEmoji) return;
    soundFx.playButton();

    const payload = selectedInlineEmoji
      ? `[EMOJI:${selectedInlineEmoji.id}] ${trimmed || selectedInlineEmoji.label}`
      : trimmed;

    onSendMessage(payload);
    setChatText('');
    setSelectedInlineEmoji(null);
    setShowEmojiInsertBar(false);
    setIsOpen(false);
  };

  const handleSendPackEmoji = (item: PackEmojiItem) => {
    soundFx.playButton();
    onSendMessage(`[EMOJI:${item.id}] ${item.label}`);
    setIsOpen(false);
  };

  const handleSendQuickPhrase = (phrase: string) => {
    soundFx.playButton();
    onSendMessage(phrase);
    setIsOpen(false);
  };

  const handleAttachEmojiToInput = (item: PackEmojiItem) => {
    soundFx.playButton();
    setSelectedInlineEmoji(prev => (prev?.id === item.id ? null : item));
    inputRef.current?.focus();
  };

  // Render floating toast & modal via Portal to document.body so NO game element can ever overlap it
  const portalOverlays =
    typeof document !== 'undefined'
      ? createPortal(
          <>
            {/* Live Floating Emoji / Chat Notification (Shows for 2.5 seconds then disappears) */}
            {chatEnabled && floatingToast && (() => {
              const parsed = parseChatMessageContent(floatingToast.text);
              return (
                <div
                  onClick={() => {
                    soundFx.playButton();
                    setFloatingToast(null);
                  }}
                  className={`fixed right-3 bottom-32 sm:bottom-36 z-[10000] max-w-[270px] sm:max-w-[310px] px-3.5 py-2 rounded-2xl shadow-[0_12px_32px_rgba(0,0,0,0.85)] cursor-pointer flex items-center gap-2.5 animate-bounce ${
                    isClassic
                      ? 'bg-slate-950/95 border-2 border-emerald-400 text-white'
                      : 'bg-[#140d26]/95 border-3 border-amber-400 text-white'
                  }`}
                >
                  {parsed.emojiItem ? (
                    <PackEmojiSprite
                      item={parsed.emojiItem}
                      isClassic={isClassic}
                      sizeClass="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]"
                    />
                  ) : (
                    <span className="text-xl leading-none shrink-0">💬</span>
                  )}
                  <div className="min-w-0 text-left">
                    <div className="text-[10px] font-black text-amber-300 uppercase truncate">
                      {floatingToast.senderName}
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold text-white break-words leading-tight">
                      {moderateChatText(parsed.cleanText)}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Top-Level Portal Chat & 2D/3D Emoji Modal */}
            {isOpen && (
              <div
                className="fixed inset-0 z-[9999] bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 select-none"
                onClick={() => setIsOpen(false)}
              >
                <div
                  onClick={e => e.stopPropagation()}
                  className={`w-full max-w-[365px] sm:max-w-[405px] max-h-[92dvh] overflow-y-auto rounded-3xl p-3 sm:p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)] flex flex-col gap-2 ${
                    isClassic
                      ? 'bg-slate-900 border-2 border-emerald-400 text-slate-100 font-sans'
                      : 'bg-gradient-to-b from-[#1f1338] via-[#140d26] to-[#0c0717] border-3 border-amber-400 text-slate-100'
                  }`}
                >
                  {/* Modal Header */}
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/15">
                    <div className="flex items-center gap-2">
                      <PackEmojiSprite
                        item={CARD_EMOJI_ITEMS[0]}
                        isClassic={isClassic}
                        sizeClass="w-8 h-8"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h4
                            className={
                              isClassic
                                ? 'font-extrabold text-sm sm:text-base text-white tracking-tight leading-none'
                                : 'font-comic text-base sm:text-lg text-amber-300 tracking-wide leading-none'
                            }
                          >
                            {gameTitle.toUpperCase()}
                          </h4>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              isClassic
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                                : 'bg-amber-400 text-slate-950'
                            }`}
                          >
                            {isClassic ? '2D Classic Pack' : '3D Comic Pack'}
                          </span>
                        </div>
                        <p className="text-[10px] font-bold text-slate-300 mt-0.5">
                          Tap a {isClassic ? '2D' : '3D'} Emoji Reaction or Type a Message
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setChatEnabled(!chatEnabled);
                        }}
                        className={`px-2 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition active:scale-95 border ${
                          chatEnabled
                            ? 'bg-slate-800 hover:bg-rose-600/90 text-slate-200 hover:text-white border-white/20'
                            : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-white/40'
                        }`}
                        title={chatEnabled ? 'Disable In-Game Chat' : 'Enable In-Game Chat'}
                      >
                        {chatEnabled ? (
                          <>
                            <MessageSquareOff className="w-3.5 h-3.5" />
                            <span>Mute</span>
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Enable</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setIsOpen(false);
                        }}
                        className="p-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white cursor-pointer transition active:scale-95 border border-white/30"
                        title="Close Chat"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {!chatEnabled ? (
                    <div className="py-6 px-4 rounded-2xl bg-slate-950/90 border border-white/15 flex flex-col items-center text-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-rose-400">
                        <MessageSquareOff className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-sm font-black text-white">In-Game Chat is Disabled</div>
                        <p className="text-xs text-slate-400 font-medium mt-1 leading-relaxed">
                          Incoming chat messages and floating emoji popups are hidden across all 4 games.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setChatEnabled(true);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer transition active:scale-95"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Enable In-Game Chat</span>
                      </button>
                    </div>
                  ) : (
                    <>

                  {/* 2D / 3D Emoji Pack Grid (All 12 3D or 16 2D emojis visible cleanly) */}
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 mb-1 flex items-center justify-between">
                      <span>
                        ⚡ {isClassic ? '2D Classic Emoji Pack (16)' : '3D Comic Emoji Pack (12)'}
                      </span>
                      <span className="text-slate-300 font-semibold">Tap to send (2.5s)</span>
                    </div>
                    <div
                      className={`grid grid-cols-4 gap-1.5 bg-slate-950/90 p-2 rounded-2xl border border-white/15 ${
                        isClassic ? 'max-h-[240px] overflow-y-auto' : ''
                      }`}
                    >
                      {visiblePackEmojis.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSendPackEmoji(item)}
                          className={`group py-1 px-1 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition active:scale-95 ${
                            isClassic
                              ? 'bg-slate-900/90 hover:bg-emerald-500/20 border-white/10 hover:border-emerald-400'
                              : 'bg-[#1a1130]/90 hover:bg-amber-400/20 border-white/10 hover:border-amber-400'
                          }`}
                          title={`Send ${item.label}`}
                        >
                          <PackEmojiSprite
                            item={item}
                            isClassic={isClassic}
                            sizeClass="w-11 h-11 sm:w-12 sm:h-12 group-hover:scale-110 transition-transform drop-shadow-[0_3px_6px_rgba(0,0,0,0.5)]"
                          />
                          <span className="text-[9px] font-extrabold text-slate-200 group-hover:text-amber-300 truncate max-w-full leading-tight">
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Chat Phrase Chips */}
                  <div className="flex flex-wrap gap-1">
                    {QUICK_PHRASES.map(phrase => (
                      <button
                        key={phrase}
                        type="button"
                        onClick={() => handleSendQuickPhrase(phrase)}
                        className="px-2.5 py-1 rounded-xl bg-slate-800/90 hover:bg-amber-400 hover:text-slate-950 text-[10px] font-extrabold text-slate-200 border border-white/10 transition cursor-pointer active:scale-95"
                      >
                        {phrase}
                      </button>
                    ))}
                  </div>

                  {/* Scrollable Message History Feed */}
                  <div className="h-28 sm:h-32 overflow-y-auto rounded-2xl bg-slate-950/95 border border-white/15 p-2 space-y-1.5 text-left">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 text-xs px-3 gap-1">
                        <PackEmojiSprite
                          item={CARD_EMOJI_ITEMS[1]}
                          isClassic={isClassic}
                          sizeClass="w-10 h-10 opacity-90"
                        />
                        <span>No messages yet. Tap an emoji above or type below!</span>
                      </div>
                    ) : (
                      messages.map(msg => {
                        const isMe =
                          (myPlayerId && msg.senderId === myPlayerId) ||
                          msg.senderName === myPlayerName;
                        const isSystem = msg.senderId === 'system';
                        const parsed = parseChatMessageContent(msg.text);

                        return (
                          <div
                            key={msg.id}
                            className={`px-2.5 py-1.5 rounded-xl text-xs leading-snug break-words flex items-center gap-2 ${
                              isSystem
                                ? 'bg-slate-900/90 border border-slate-700 text-slate-300 text-[11px]'
                                : isMe
                                ? 'bg-amber-500/20 border border-amber-400/40 text-white'
                                : 'bg-slate-800/90 border border-purple-400/30 text-slate-100'
                            }`}
                          >
                            {parsed.emojiItem && (
                              <PackEmojiSprite
                                item={parsed.emojiItem}
                                isClassic={isClassic}
                                sizeClass="w-9 h-9 sm:w-10 sm:h-10"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <span
                                className={`font-black mr-1.5 ${
                                  isSystem
                                    ? 'text-sky-300'
                                    : isMe
                                    ? 'text-amber-300'
                                    : 'text-emerald-300'
                                }`}
                              >
                                {msg.senderName}:
                              </span>
                              <span className="font-semibold">{moderateChatText(parsed.cleanText)}</span>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={feedEndRef} />
                  </div>

                  {/* Optional Inline 2D/3D Emoji Attachment Strip for Text Input */}
                  {showEmojiInsertBar && (
                    <div className="flex items-center gap-1.5 overflow-x-auto py-1.5 px-2 rounded-xl bg-slate-950 border border-amber-400/50">
                      {visiblePackEmojis.map(item => {
                        const isSelected = selectedInlineEmoji?.id === item.id;
                        return (
                          <button
                            key={`attach_${item.id}`}
                            type="button"
                            onClick={() => handleAttachEmojiToInput(item)}
                            className={`p-1 rounded-lg shrink-0 cursor-pointer border transition ${
                              isSelected
                                ? 'bg-amber-400/30 border-amber-400 scale-105'
                                : 'bg-slate-900 hover:bg-slate-800 border-transparent'
                            }`}
                            title={`Attach ${item.label} to message`}
                          >
                            <PackEmojiSprite
                              item={item}
                              isClassic={isClassic}
                              sizeClass="w-7 h-7"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Chat Text Input Box + Emoji Picker Toggle + Send Button */}
                  <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playButton();
                        setShowEmojiInsertBar(prev => !prev);
                      }}
                      className={`p-2 rounded-xl border cursor-pointer transition shrink-0 flex items-center justify-center ${
                        showEmojiInsertBar || selectedInlineEmoji
                          ? 'bg-amber-400 text-slate-950 border-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-white/15'
                      }`}
                      title="Attach 2D/3D Emoji to message"
                    >
                      {selectedInlineEmoji ? (
                        <PackEmojiSprite
                          item={selectedInlineEmoji}
                          isClassic={isClassic}
                          sizeClass="w-5 h-5"
                        />
                      ) : (
                        <Smile className="w-4 h-4" />
                      )}
                    </button>

                    <input
                      ref={inputRef}
                      type="text"
                      value={chatText}
                      onChange={e => setChatText(e.target.value)}
                      placeholder={
                        selectedInlineEmoji
                          ? `Add text to ${selectedInlineEmoji.label}...`
                          : 'Type a message...'
                      }
                      maxLength={140}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-white/20 focus:border-amber-400 focus:outline-none text-xs text-white font-semibold"
                    />

                    <button
                      type="submit"
                      disabled={!chatText.trim() && !selectedInlineEmoji}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-40 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1 shadow cursor-pointer transition active:scale-95 shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                    </>
                  )}
                </div>
              </div>
            )}
          </>,
          document.body
        )
      : null;

  if (isPlatformChatLocked) {
    return null;
  }

  return (
    <div className="relative inline-flex items-center shrink-0 select-none">
      {/* Easy-Click Chat & Emoji Button right near the player's In-Hand Cards */}
      <button
        type="button"
        onClick={() => {
          soundFx.playButton();
          setIsOpen(prev => !prev);
        }}
        title={chatEnabled ? 'Open Chat & Emojis' : 'In-Game Chat Disabled (Click to enable)'}
        aria-label={chatEnabled ? 'Open Chat & Emojis' : 'In-Game Chat Disabled'}
        className={`relative flex items-center justify-center gap-1 cursor-pointer transition active:translate-y-0.5 shrink-0 ${
          compactButton
            ? 'px-2 py-1 rounded-xl text-[10px] sm:text-xs font-black'
            : 'px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full text-[10px] sm:text-xs font-black'
        } ${
          !chatEnabled
            ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-400 border-2 border-slate-600 shadow-sm'
            : isClassic
            ? 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-2 border-amber-400/80 shadow-md'
            : 'bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:from-amber-200 hover:to-orange-400 text-slate-950 border-2 border-slate-950 shadow-[0_3px_0_#000]'
        }`}
      >
        {chatEnabled ? (
          <>
            <PackEmojiSprite
              item={CARD_EMOJI_ITEMS[0]}
              isClassic={isClassic}
              sizeClass={compactButton ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-5 h-5 sm:w-6 sm:h-6'}
            />
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            {showLabel && <span>CHAT</span>}
            {unreadCount > 0 && (
              <span className="ml-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center border border-white shadow animate-bounce">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </>
        ) : (
          <>
            <MessageSquareOff className="w-3.5 h-3.5 shrink-0 text-rose-400" />
            {showLabel && <span>CHAT OFF</span>}
          </>
        )}
      </button>

      {portalOverlays}
    </div>
  );
};
