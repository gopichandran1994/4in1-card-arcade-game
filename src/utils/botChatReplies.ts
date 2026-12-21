import type { CareerGameId } from './careerStatsManager';

const FALLBACK_BOT_NAMES: Record<CareerGameId, string[]> = {
  COLOR_CLASH: ['Mia', 'Noah', 'Emma', 'Leo'],
  STAY_ALIVE: ['Viper AI', 'Nova AI', 'Blaze AI', 'Rex Bot'],
  FIVE_IN_A_ROW: ['Captain Zap', 'Blaze Viper', 'Lady Nova', 'King of Spades'],
  DONKEY: ['Leo', 'Zara', 'Kai', 'Ace Guard'],
};

interface ReplyCandidate {
  emojiId: string;
  text: string;
}

const GENERAL_REPLIES: Record<CareerGameId, ReplyCandidate[]> = {
  COLOR_CLASH: [
    { emojiId: 'cool', text: 'Watch out for my next +2!' },
    { emojiId: 'laugh', text: 'Haha, nice card play!' },
    { emojiId: 'star', text: 'Wait until you see my Wild card!' },
    { emojiId: 'think', text: 'Hmm, plotting a big Reverse...' },
    { emojiId: 'crown', text: 'This table is heating up!' },
  ],
  STAY_ALIVE: [
    { emojiId: 'shock', text: 'Careful—the total is getting close to 21!' },
    { emojiId: 'cool', text: 'My 5 A-L-I-V-E lives are safe!' },
    { emojiId: 'secret', text: 'Hope you are ready for a Bomb card!' },
    { emojiId: 'laugh', text: 'Haha, barely survived that round!' },
    { emojiId: 'star', text: 'Staying alive like a pro!' },
  ],
  FIVE_IN_A_ROW: [
    { emojiId: 'think', text: 'I see that diagonal you are building!' },
    { emojiId: 'cool', text: 'Saving my Two-Eyed Jack for the win!' },
    { emojiId: 'star', text: 'Great spot on the 10×10 board!' },
    { emojiId: 'secret', text: 'Watch out for a One-Eyed Jack!' },
    { emojiId: 'trophy', text: 'First to 5-in-a-Row takes it!' },
  ],
  DONKEY: [
    { emojiId: 'laugh', text: 'Hee-Haw! Watch out for a Cutting Card!' },
    { emojiId: 'cool', text: 'Following suit like a champion!' },
    { emojiId: 'shock', text: 'Do NOT make me pick up this pile!' },
    { emojiId: 'secret', text: 'I am shedding my high cards fast!' },
    { emojiId: 'crown', text: 'Ace of Spades energy right there!' },
  ],
};

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Generates a natural, context-aware AI bot chat reply using the in-game 2D/3D `[EMOJI:<id>]` pack.
 */
export function buildBotChatReply(
  game: CareerGameId,
  userMessage: string,
  seatedBotNames?: string[]
): { senderName: string; text: string } {
  const validBots = (seatedBotNames || []).filter(n => n && n.trim().length > 0);
  const pool = validBots.length > 0 ? validBots : FALLBACK_BOT_NAMES[game];
  const senderName = pickRandom(pool);

  const lower = userMessage.toLowerCase();
  const emojiMatch = userMessage.match(/^\[EMOJI:([a-z0-9_]+)\]/i);
  const emojiId = emojiMatch ? emojiMatch[1].toLowerCase() : '';

  let reply: ReplyCandidate;

  if (/\b(hi|hello|hey|yo|sup|welcome)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: 'love', text: 'Hey! Good luck and have fun!' },
      { emojiId: 'cool', text: 'Welcome to the table! Ready to play?' },
      { emojiId: 'star', text: 'Hello! Let the best hero win!' },
    ]);
  } else if (
    emojiId === 'heart_spade' ||
    emojiId === 'trophy' ||
    emojiId === 'win' ||
    emojiId === 'crown' ||
    /\b(gg|good game|well played|nice move|great partner|awesome)\b/.test(lower)
  ) {
    reply = pickRandom([
      { emojiId: 'heart_spade', text: 'GG! Well played!' },
      { emojiId: 'trophy', text: 'Thanks! Great match so far!' },
      { emojiId: 'cool', text: 'Right back at you, sharp move!' },
    ]);
  } else if (
    emojiId === 'sleep' ||
    /\b(hurry|fast|slow|wait|your turn)\b/.test(lower)
  ) {
    reply = pickRandom([
      { emojiId: 'think', text: 'On it! Making my move right now!' },
      { emojiId: 'cool', text: 'Patience—genius takes a second!' },
      { emojiId: 'laugh', text: 'Haha, speeding it up!' },
    ]);
  } else if (
    emojiId === 'laugh' ||
    emojiId === 'rofl' ||
    /\b(haha|lol|lmao|hehe|funny|gotcha)\b/.test(lower)
  ) {
    reply = pickRandom([
      { emojiId: 'rofl', text: 'Haha! Just wait till my next turn!' },
      { emojiId: 'shock', text: 'Don’t laugh yet—comeback incoming!' },
      { emojiId: 'cool', text: 'Alright, that was pretty funny!' },
    ]);
  } else if (
    emojiId === 'angry' ||
    emojiId === 'cry' ||
    emojiId === 'plead' ||
    /\b(mad|angry|unfair|ouch|nooo|please|gentle|sorry)\b/.test(lower)
  ) {
    reply = pickRandom([
      { emojiId: 'plead', text: 'No hard feelings—just playing my hand!' },
      { emojiId: 'laugh', text: 'All fair in card night!' },
      { emojiId: 'love', text: 'Shake it off, you’ve got this!' },
    ]);
  } else if (
    emojiId === 'shock' ||
    /\b(no way|wow|what|watch out|omg|whoa)\b/.test(lower)
  ) {
    reply = pickRandom([
      { emojiId: 'cool', text: 'All part of the master plan!' },
      { emojiId: 'star', text: 'Told you to expect surprises!' },
      { emojiId: 'laugh', text: 'Wild twist, right?!' },
    ]);
  } else if (emojiId === 'secret' || emojiId === 'think') {
    reply = pickRandom([
      { emojiId: 'shock', text: 'Uh oh… what are you planning?!' },
      { emojiId: 'think', text: 'I’ve got a counter ready for that!' },
      { emojiId: 'cool', text: 'Two can play mind games!' },
    ]);
  } else if (emojiId === 'love' || /\b(love|thanks|thank you|thx|nice)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: 'love', text: 'Love this game night energy!' },
      { emojiId: 'star', text: 'Cheers! Best table in the arcade!' },
    ]);
  } else {
    reply = pickRandom(GENERAL_REPLIES[game]);
  }

  return {
    senderName,
    text: `[EMOJI:${reply.emojiId}] ${reply.text}`,
  };
}
