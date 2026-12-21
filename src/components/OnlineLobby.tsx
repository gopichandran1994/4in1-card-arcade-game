import React, { useState } from 'react';
import {
  Globe,
  Plus,
  Users,
  Copy,
  Check,
  Play,
  ArrowLeft,
  Sparkles,
  MessageSquare,
  Send,
  Share2,
  Shield,
  RefreshCw,
  Lock,
  Unlock,
  Wifi,
} from 'lucide-react';
import { Socket } from 'socket.io-client';
import { ChipColor, OnlineRoomState, OnlineRoomSummary } from '../types/game';
import { soundFx } from '../utils/audio';
import { getPublicAppUrl, isDevSandboxUrl } from '../utils/shareUtils';
import { isLocalWifiModeAvailable } from '../utils/portalEnvironment';
import { LocalWifiLobbyPanel, LocalWifiWaitingBanner } from './LocalWifiLobbyPanel';
import { TurnTimerOption, TurnTimerSelector } from './TurnTimerControl';

interface OnlineLobbyProps {
  playerId: string;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  socket?: Socket | null;
  initialLobbyTab?: 'WIFI' | 'ONLINE';
  isConnected: boolean;
  publicRooms: OnlineRoomSummary[];
  currentRoom: OnlineRoomState | null;
  errorMsg: string | null;
  onClearError: () => void;
  onCreateRoom: (
    roomName: string,
    maxPlayers: 2 | 3 | 4,
    isPublic: boolean,
    isTeamMode?: boolean,
    turnTimeLimit?: number
  ) => void;
  onJoinRoom: (roomId: string) => void;
  onQuickMatch: (turnTimeLimit?: number) => void;
  onAddBot?: () => void;
  onRemoveBot?: (botId: string) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
  onRefreshRooms: () => void;
  onBackToTitle: () => void;
}

export const OnlineLobby: React.FC<OnlineLobbyProps> = ({
  playerId,
  playerName,
  onPlayerNameChange,
  socket = null,
  initialLobbyTab = 'ONLINE',
  isConnected,
  publicRooms,
  currentRoom,
  errorMsg,
  onClearError,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
  onAddBot,
  onRemoveBot,
  onStartMatch,
  onLeaveRoom,
  onSendChat,
  onRefreshRooms,
  onBackToTitle,
}) => {
  const localWifiAvailable = isLocalWifiModeAvailable();
  const [lobbyTab, setLobbyTab] = useState<'WIFI' | 'ONLINE'>(() =>
    localWifiAvailable ? initialLobbyTab : 'ONLINE'
  );
  const [joinCode, setJoinCode] = useState('');
  const [newRoomName, setNewRoomName] = useState(`${playerName || 'Hero'}'s Clash`);
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(4);
  const [isTeamMode, setIsTeamMode] = useState<boolean>(true);
  const [isPublic, setIsPublic] = useState(true);
  const [turnTimeLimit, setTurnTimeLimit] = useState<TurnTimerOption>(30);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [chatInput, setChatInput] = useState('');

  const chipColorBadge: Record<ChipColor, string> = {
    blue: 'bg-blue-600 border-blue-400 text-white',
    red: 'bg-red-600 border-red-400 text-white',
    green: 'bg-emerald-600 border-emerald-400 text-white',
    amber: 'bg-amber-500 border-amber-300 text-slate-950',
    purple: 'bg-purple-600 border-purple-400 text-white',
  };

  const handleCopyCode = (code: string) => {
    soundFx.playButton();
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyInviteLink = (code: string) => {
    soundFx.playButton();
    const url = getPublicAppUrl(`?room=${code}`);
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput);
    setChatInput('');
  };

  // View 1: Inside a waiting room lobby
  if (currentRoom && currentRoom.status === 'WAITING') {
    const isHost = currentRoom.hostId === playerId;
    const roomIsTeam = Boolean(currentRoom.isTeamMode);
    const canStart = isHost && currentRoom.players.length >= 1;

    return (
      <div className="w-full max-w-4xl mx-auto p-3 sm:p-6 animate-pop">
        <div className="bg-slate-900/95 border-4 border-amber-400 rounded-3xl p-5 sm:p-7 comic-shadow-lg text-slate-100">
          {/* Top header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  onLeaveRoom();
                }}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition active:scale-95 cursor-pointer"
                title="Leave Lobby"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold uppercase tracking-wider">
                    {roomIsTeam
                      ? `2 vs. 2 Team Lobby (${currentRoom.players.length}/4)`
                      : `1 vs Friends / Bots (${currentRoom.players.length}/${currentRoom.maxPlayers})`}
                  </span>
                  <span className="text-xs text-slate-400">
                    Target: {currentRoom.targetRows}{' '}
                    {currentRoom.targetRows === 1 ? '5-in-a-Row' : '5-in-a-Rows'}
                  </span>
                  {currentRoom.turnTimeLimit && currentRoom.turnTimeLimit > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-300 text-[11px] font-bold">
                      ⏱ {currentRoom.turnTimeLimit}s Turn
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-400 text-[11px] font-bold">
                      ⏱ Unlimited
                    </span>
                  )}
                </div>
                <h2 className="font-comic text-2xl sm:text-4xl text-amber-400 tracking-wide mt-0.5">
                  {currentRoom.roomName}
                </h2>
              </div>
            </div>

            {/* Room Invite Code Box */}
            <div className="flex items-center gap-2 bg-slate-950 px-3.5 py-2 rounded-2xl border-2 border-slate-700">
              <div className="text-left mr-2">
                <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  Room Code
                </span>
                <span className="font-mono font-black text-xl sm:text-2xl text-amber-400 tracking-widest">
                  {currentRoom.roomId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopyCode(currentRoom.roomId)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                title="Copy Room Code"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyInviteLink(currentRoom.roomId)}
                className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                title="Copy Direct Invite Link"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span className="hidden sm:inline">{copiedLink ? 'Link Copied!' : 'Invite Link'}</span>
              </button>
            </div>
          </div>

          {/* Public Invite Notice for host */}
          {isDevSandboxUrl() && (
            <div className="mb-4 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-emerald-500/40 flex items-center justify-between text-xs">
              <span className="text-slate-300">
                <strong className="text-emerald-400">Public invite enabled:</strong> &ldquo;Invite Link&rdquo; generates the public link (<code className="text-emerald-300 font-mono">ais-pre-...</code>) so friends can join directly on their phones without Google sign-in.
              </span>
              <button
                type="button"
                onClick={() => handleCopyInviteLink(currentRoom.roomId)}
                className="shrink-0 ml-3 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
              >
                {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedLink ? 'Copied' : 'Copy Public Link'}</span>
              </button>
            </div>
          )}

          <LocalWifiWaitingBanner game="FIVE_IN_A_ROW" roomId={currentRoom.roomId} />

          {/* Players & Chat Split */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 my-6">
            {/* Left: Player Slots (Up to 4 Players: Friends & AI Bots) */}
            <div className="md:col-span-7 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  <span>
                    {roomIsTeam
                      ? `2 vs. 2 Team Roster (${currentRoom.players.length}/4)`
                      : `Player Roster (${currentRoom.players.length}/${currentRoom.maxPlayers} · Friends & Bots)`}
                  </span>
                </h3>
                {isHost && currentRoom.players.length < currentRoom.maxPlayers && onAddBot && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      onAddBot();
                    }}
                    className="px-3 py-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1 border border-sky-300 shadow cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add AI Bot</span>
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {Array.from({ length: currentRoom.maxPlayers }).map((_, idx) => {
                  const p = currentRoom.players[idx];
                  const isBlueSeat = idx % 2 === 0;
                  const seatTeamLabel = roomIsTeam
                    ? isBlueSeat
                      ? 'Team 1 (Blue Chips)'
                      : 'Team 2 (Red Chips)'
                    : `Seat ${idx + 1}`;
                  if (p) {
                    return (
                      <div
                        key={p.id}
                        className="p-3.5 rounded-2xl bg-slate-800/90 border-2 border-slate-700 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-comic text-lg shadow ${
                              chipColorBadge[p.color]
                            }`}
                          >
                            {p.type === 'ai' ? '🤖' : p.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white text-sm sm:text-base">
                                {p.name}
                              </span>
                              {p.id === playerId && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold">
                                  YOU
                                </span>
                              )}
                              {p.id === currentRoom.hostId && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                                  HOST
                                </span>
                              )}
                              {p.type === 'ai' && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold">
                                  AI BOT
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-400">
                              {seatTeamLabel} · {p.color.toUpperCase()} CHIPS
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isHost && p.type === 'ai' && onRemoveBot && (
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.playButton();
                                onRemoveBot(p.id);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 text-xs font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                          <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                            <Check className="w-4 h-4" />
                            Ready
                          </span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`empty-${idx}`}
                      className="p-3.5 rounded-2xl bg-slate-950/50 border-2 border-dashed border-slate-800 flex items-center justify-between text-slate-400"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full border bg-slate-900 border-slate-700 flex items-center justify-center text-xs">
                          🤖
                        </div>
                        <div>
                          <span className="text-xs sm:text-sm font-semibold block text-slate-300">
                            Waiting for Friend or AI Bot (Seat {idx + 1})
                          </span>
                          <span className="text-[11px] text-slate-500">{seatTeamLabel}</span>
                        </div>
                      </div>
                      {isHost && onAddBot ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playButton();
                            onAddBot();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40 text-[11px] font-bold cursor-pointer"
                        >
                          + Add Bot
                        </button>
                      ) : (
                        <span className="text-[11px] text-amber-400/80 uppercase font-bold">
                          Open / AI Slot
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Start Clash CTA */}
              <div className="pt-3">
                {isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      onStartMatch();
                    }}
                    disabled={!canStart}
                    className="w-full py-3.5 px-6 rounded-2xl font-comic text-2xl tracking-wider flex items-center justify-center gap-2 transition active:scale-95 bg-gradient-to-r from-amber-400 via-orange-500 to-red-600 text-slate-950 border-2 border-yellow-200 shadow-xl cursor-pointer"
                  >
                    <Play className="w-6 h-6 fill-current" />
                    <span>
                      {currentRoom.players.length < currentRoom.maxPlayers
                        ? `START CLASH (${currentRoom.players.length} READY + AUTO-FILL ${
                            currentRoom.maxPlayers - currentRoom.players.length
                          } AI BOTS)`
                        : 'START ONLINE CLASH NOW!'}
                    </span>
                  </button>
                ) : (
                  <div className="w-full py-3.5 px-4 rounded-2xl bg-slate-800/80 border border-slate-700 text-center text-xs sm:text-sm text-amber-300 font-semibold animate-pulse">
                    Waiting for Host to launch the match...
                  </div>
                )}
              </div>
            </div>

            {/* Right: Lobby Chat */}
            <div className="md:col-span-5 flex flex-col bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 h-72">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-400 pb-2 border-b border-slate-800">
                <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                <span>Lobby Comms & Taunts</span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 py-2.5 pr-1 text-xs">
                {currentRoom.chat.map(msg => (
                  <div key={msg.id} className="leading-relaxed">
                    <span className="font-bold text-amber-400">{msg.senderName}: </span>
                    <span className="text-slate-200">{msg.text}</span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleChatSubmit} className="flex gap-1.5 pt-2 border-t border-slate-800">
                <input
                  type="text"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  placeholder="Say hello or send a taunt..."
                  maxLength={120}
                  className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center transition"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // View 2: Main Online Matchmaking & Lobby Browser
  return (
    <div className="w-full max-w-5xl mx-auto p-3 sm:p-6 animate-pop">
      <div className="bg-slate-900/95 border-4 border-amber-400 rounded-3xl p-5 sm:p-7 comic-shadow-lg text-slate-100">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onBackToTitle();
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                  World Arena Matchmaking (1 vs Friends / Bots up to 4 Players)
                </span>
                <span className="text-slate-600">·</span>
                <span
                  className={`text-xs font-semibold ${
                    isConnected ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {isConnected ? 'Server Online' : 'Connecting...'}
                </span>
              </div>
              <h1 className="font-comic text-3xl sm:text-4xl text-amber-400 tracking-wide">
                ONLINE MULTIPLAYER CLASH
              </h1>
            </div>
          </div>

          {/* Player Name Input + Quick Match Button */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5">
              <span className="text-[11px] text-slate-400 mr-2 font-semibold">Hero Name:</span>
              <input
                type="text"
                value={playerName}
                onChange={e => onPlayerNameChange(e.target.value)}
                maxLength={16}
                className="bg-transparent text-white font-bold text-xs sm:text-sm focus:outline-none w-28 sm:w-32"
                placeholder="Ace Hero"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.playButton();
                onQuickMatch(turnTimeLimit);
              }}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-red-600 hover:from-amber-300 hover:to-red-500 text-slate-950 font-comic text-lg tracking-wider shadow-lg flex items-center gap-2 transition active:scale-95 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 fill-slate-950" />
              <span>QUICK MATCH</span>
            </button>
          </div>
        </div>

        {/* Local Wi-Fi is available on the standalone website only. */}
        {localWifiAvailable && <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-950 border border-slate-800 mt-4">
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setLobbyTab('WIFI');
              socket?.emit('wifi:list_rooms');
            }}
            className={`py-2.5 px-3 rounded-xl font-comic text-base sm:text-xl tracking-wide flex items-center justify-center gap-2 transition cursor-pointer ${
              lobbyTab === 'WIFI'
                ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-lg'
                : 'text-emerald-300 hover:bg-slate-900'
            }`}
          >
            <Wifi className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>LOCAL WI-FI (SAME WI-FI NETWORK)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.playButton();
              setLobbyTab('ONLINE');
              onRefreshRooms();
            }}
            className={`py-2.5 px-3 rounded-xl font-comic text-base sm:text-xl tracking-wide flex items-center justify-center gap-2 transition cursor-pointer ${
              lobbyTab === 'ONLINE'
                ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-lg'
                : 'text-slate-300 hover:bg-slate-900'
            }`}
          >
            <Globe className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>WORLD ONLINE ARENA</span>
          </button>
        </div>}

        {/* Error Toast */}
        {errorMsg && lobbyTab === 'ONLINE' && (
          <div className="mt-4 p-3 rounded-xl bg-red-950/90 border border-red-500 text-red-200 text-xs font-semibold flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-red-300 hover:text-white font-bold ml-4 underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {lobbyTab === 'WIFI' ? (
          <div className="mt-5">
            <LocalWifiLobbyPanel
              game="FIVE_IN_A_ROW"
              gameTitle="5-in-a-Row"
              playerName={playerName}
              socket={socket}
              isSocketConnected={isConnected}
              onHostWifiRoom={roomName =>
                onCreateRoom(roomName, maxPlayers, true, isTeamMode, turnTimeLimit)
              }
              onJoinWifiRoom={roomCode => onJoinRoom(roomCode)}
              errorMessage={errorMsg}
              onClearError={onClearError}
              maxPlayersLabel={isTeamMode ? '2vs2 Teams (4P)' : `${maxPlayers}P FFA`}
              customHostSettings={
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                      Match Format:
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setMaxPlayers(4);
                          setIsTeamMode(true);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          maxPlayers === 4 && isTeamMode
                            ? 'bg-sky-600 text-white border-sky-300 shadow'
                            : 'bg-slate-950 text-slate-400 border-slate-700'
                        }`}
                      >
                        2 vs. 2 Teams (4P)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setMaxPlayers(2);
                          setIsTeamMode(false);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          maxPlayers === 2 && !isTeamMode
                            ? 'bg-amber-500 text-slate-950 border-amber-300 shadow'
                            : 'bg-slate-950 text-slate-400 border-slate-700'
                        }`}
                      >
                        2 Players (1v1)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setMaxPlayers(3);
                          setIsTeamMode(false);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          maxPlayers === 3 && !isTeamMode
                            ? 'bg-emerald-600 text-white border-emerald-300 shadow'
                            : 'bg-slate-950 text-slate-400 border-slate-700'
                        }`}
                      >
                        3 Players FFA
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playButton();
                          setMaxPlayers(4);
                          setIsTeamMode(false);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          maxPlayers === 4 && !isTeamMode
                            ? 'bg-purple-600 text-white border-purple-300 shadow'
                            : 'bg-slate-950 text-slate-400 border-slate-700'
                        }`}
                      >
                        4 Players FFA
                      </button>
                    </div>
                  </div>
                  <TurnTimerSelector
                    value={turnTimeLimit}
                    onChange={setTurnTimeLimit}
                    compact
                  />
                </div>
              }
            />
          </div>
        ) : (
        /* Main 2-Column Content: Create / Join by Code vs Public Lobbies */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
          {/* Left Column: Create Lobby & Join by Private Code */}
          <div className="lg:col-span-5 space-y-5">
            {/* Join by Room Code Card */}
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
              <h3 className="font-comic text-xl text-sky-400 tracking-wide">
                JOIN BY INVITE CODE
              </h3>
              <p className="text-xs text-slate-400">
                Have a 6-character code from a friend? Enter it below to jump straight into their clash.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={e => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="E.G. HERO99"
                  maxLength={8}
                  className="flex-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-amber-300 font-mono font-bold text-sm uppercase tracking-widest focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!joinCode.trim()) return;
                    soundFx.playButton();
                    onJoinRoom(joinCode.trim());
                  }}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer"
                >
                  Join Room
                </button>
              </div>
            </div>

            {/* Create New Lobby Card */}
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3.5">
              <h3 className="font-comic text-xl text-amber-400 tracking-wide flex items-center gap-2">
                <Plus className="w-5 h-5" />
                <span>CREATE NEW CLASH LOBBY</span>
              </h3>

              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">
                  Lobby Name
                </label>
                <input
                  type="text"
                  value={newRoomName}
                  onChange={e => setNewRoomName(e.target.value)}
                  maxLength={26}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-amber-400"
                  placeholder="Enter lobby name"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">
                  Match Format (1 vs Friends / Bots up to 4 Players)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setMaxPlayers(4);
                      setIsTeamMode(true);
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      maxPlayers === 4 && isTeamMode
                        ? 'bg-sky-600 text-white border-sky-300 shadow'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    2 vs. 2 Teams (4P)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setMaxPlayers(2);
                      setIsTeamMode(false);
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      maxPlayers === 2 && !isTeamMode
                        ? 'bg-amber-500 text-slate-950 border-amber-300 shadow'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    2 Players (1v1)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setMaxPlayers(3);
                      setIsTeamMode(false);
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      maxPlayers === 3 && !isTeamMode
                        ? 'bg-emerald-600 text-white border-emerald-300 shadow'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    3 Players FFA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playButton();
                      setMaxPlayers(4);
                      setIsTeamMode(false);
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      maxPlayers === 4 && !isTeamMode
                        ? 'bg-purple-600 text-white border-purple-300 shadow'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    4 Players FFA
                  </button>
                </div>
              </div>

              <TurnTimerSelector value={turnTimeLimit} onChange={setTurnTimeLimit} />

              <div>
                <label className="block text-xs text-slate-400 font-semibold mb-1">
                  Visibility
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPublic(true)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isPublic
                        ? 'bg-emerald-600 text-white border-emerald-400'
                        : 'bg-slate-900 text-slate-400 border-slate-700'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Public Match</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPublic(false)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      !isPublic
                        ? 'bg-purple-600 text-white border-purple-400'
                        : 'bg-slate-900 text-slate-400 border-slate-700'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Private Code Only</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playButton();
                  onCreateRoom(
                    newRoomName.trim() || `${playerName}'s Clash`,
                    maxPlayers,
                    isPublic,
                    isTeamMode,
                    turnTimeLimit
                  );
                }}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-comic text-xl tracking-wider shadow-md transition active:scale-95 cursor-pointer"
              >
                CREATE & OPEN LOBBY
              </button>
            </div>
          </div>

          {/* Right Column: Public Matchmaking Lobbies */}
          <div className="lg:col-span-7 flex flex-col bg-slate-950/70 border border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                <h3 className="font-comic text-xl text-white tracking-wide">
                  OPEN PUBLIC MATCHES ({publicRooms.length})
                </h3>
              </div>
              <button
                onClick={() => {
                  soundFx.playButton();
                  onRefreshRooms();
                }}
                className="p-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition active:scale-95"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 my-3 max-h-[360px]">
              {publicRooms.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center text-center p-4 text-slate-400">
                  <Shield className="w-10 h-10 text-slate-600 mb-2" />
                  <p className="text-sm font-bold text-slate-300">
                    No open public lobbies waiting right now
                  </p>
                  <p className="text-xs text-slate-500 max-w-xs mt-1">
                    Click &ldquo;Create & Open Lobby&rdquo; on the left or hit &ldquo;Quick Match&rdquo; to host a new arena!
                  </p>
                </div>
              ) : (
                publicRooms.map(room => (
                  <div
                    key={room.roomId}
                    className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-amber-500/50 flex items-center justify-between gap-3 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm sm:text-base">
                          {room.roomName}
                        </span>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-amber-400 border border-slate-700">
                          #{room.roomId}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>Host: {room.hostName}</span>
                        <span>·</span>
                        <span>Target: {room.targetRows} {room.targetRows === 1 ? 'Row' : 'Rows'}</span>
                        {room.turnTimeLimit && room.turnTimeLimit > 0 ? (
                          <span className="text-sky-300 font-semibold">· ⏱ {room.turnTimeLimit}s Turn</span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-800 text-emerald-400 border border-slate-700">
                        {room.playerCount}/{room.maxPlayers} Players
                      </span>
                      <button
                        onClick={() => {
                          soundFx.playButton();
                          onJoinRoom(room.roomId);
                        }}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition active:scale-95"
                      >
                        Join Clash
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
