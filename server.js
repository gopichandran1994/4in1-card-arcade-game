// server.ts
import express from "express";
import fs from "fs";
import os from "os";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";

// src/utils/fiveInARowBoard.ts
var BOARD_LAYOUT = [
  ["FREE", "2S", "3S", "4S", "5S", "6S", "7S", "8S", "9S", "FREE"],
  ["6C", "5C", "4C", "3C", "2C", "AH", "KH", "QH", "10H", "10S"],
  ["7C", "AS", "2D", "3D", "4D", "5D", "6D", "7D", "9H", "QS"],
  ["8C", "KS", "6C", "5C", "4C", "3C", "2C", "8D", "8H", "KS"],
  ["9C", "QS", "7C", "6H", "5H", "4H", "AH", "9D", "7H", "AS"],
  ["10C", "10S", "8C", "7H", "2H", "3H", "KH", "10D", "6H", "2D"],
  ["QC", "9S", "9C", "8H", "9H", "10H", "QH", "QD", "5H", "3D"],
  ["KC", "8S", "10C", "QC", "KC", "AC", "AD", "KD", "4H", "4D"],
  ["AC", "7S", "6S", "5S", "4S", "3S", "2S", "2H", "3H", "5D"],
  ["FREE", "AD", "KD", "QD", "10D", "9D", "8D", "7D", "6D", "FREE"]
];
function parseCardCode(code, idPrefix = "card") {
  if (code === "FREE") return null;
  const suitChar = code.slice(-1);
  const rankStr = code.slice(0, -1);
  const suitMap = {
    "S": "\u2660",
    "H": "\u2665",
    "D": "\u2666",
    "C": "\u2663"
  };
  const suit = suitMap[suitChar] || "\u2660";
  const isRed = suit === "\u2665" || suit === "\u2666";
  let jackType = "NONE";
  if (rankStr === "J") {
    if (suitChar === "C" || suitChar === "D") {
      jackType = "TWO_EYED";
    } else {
      jackType = "ONE_EYED";
    }
  }
  return {
    id: `${idPrefix}-${code}-${Math.random().toString(36).substring(2, 7)}`,
    rank: rankStr,
    suit,
    suitCode: suitChar,
    label: `${rankStr}${suit}`,
    isRed,
    jackType
  };
}
function initializeBoard() {
  return BOARD_LAYOUT.map(
    (row, r) => row.map((code, c) => ({
      row: r,
      col: c,
      code,
      card: parseCardCode(code, `board-${r}-${c}`),
      isCorner: code === "FREE",
      chip: null,
      lockedInRow: false,
      rowId: null
    }))
  );
}
function createDeck() {
  const suits = ["S", "H", "D", "C"];
  const ranks = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
  const deck = [];
  for (let d = 1; d <= 2; d++) {
    for (const suit of suits) {
      for (const rank of ranks) {
        const code = `${rank}${suit}`;
        const card = parseCardCode(code, `deck-${d}`);
        if (card) {
          deck.push(card);
        }
      }
    }
  }
  return shuffle(deck);
}
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function getPlayableSpaces(board, card, currentPlayerColor) {
  const spaces = [];
  if (card.jackType === "TWO_EYED") {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = board[r][c];
        if (!cell.isCorner && cell.chip === null) {
          spaces.push({ row: r, col: c, action: "place" });
        }
      }
    }
    return spaces;
  }
  if (card.jackType === "ONE_EYED") {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = board[r][c];
        if (!cell.isCorner && cell.chip !== null && cell.chip !== currentPlayerColor && !cell.lockedInRow) {
          spaces.push({ row: r, col: c, action: "remove" });
        }
      }
    }
    return spaces;
  }
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const cell = board[r][c];
      if (!cell.isCorner && cell.code === `${card.rank}${card.suitCode}` && cell.chip === null) {
        spaces.push({ row: r, col: c, action: "place" });
      }
    }
  }
  return spaces;
}
function isDeadCard(board, card) {
  if (card.jackType !== "NONE") return false;
  const cardCode = `${card.rank}${card.suitCode}`;
  let matchesFound = 0;
  let occupiedCount = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const cell = board[r][c];
      if (!cell.isCorner && cell.code === cardCode) {
        matchesFound++;
        if (cell.chip !== null) {
          occupiedCount++;
        }
      }
    }
  }
  return matchesFound > 0 && matchesFound === occupiedCount;
}
function detectFiveInARows(board) {
  const newBoard = board.map(
    (row) => row.map((cell) => ({
      ...cell,
      lockedInRow: false,
      rowId: null
    }))
  );
  const completedRows = [];
  const players = ["blue", "green", "red", "amber", "purple"];
  for (const color of players) {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c <= 5; c++) {
        checkAndRecord(r, c, 0, 1, color);
      }
    }
    for (let r = 0; r <= 5; r++) {
      for (let c = 0; c < 10; c++) {
        checkAndRecord(r, c, 1, 0, color);
      }
    }
    for (let r = 0; r <= 5; r++) {
      for (let c = 0; c <= 5; c++) {
        checkAndRecord(r, c, 1, 1, color);
      }
    }
    for (let r = 4; r < 10; r++) {
      for (let c = 0; c <= 5; c++) {
        checkAndRecord(r, c, -1, 1, color);
      }
    }
  }
  function checkAndRecord(startR, startC, dr, dc, color) {
    const lineCells = [];
    for (let i = 0; i < 5; i++) {
      const currR = startR + dr * i;
      const currC = startC + dc * i;
      const cell = newBoard[currR][currC];
      if (cell.isCorner) {
        lineCells.push({ row: currR, col: currC });
      } else if (cell.chip === color) {
        lineCells.push({ row: currR, col: currC });
      } else {
        return;
      }
    }
    const nonCornerLocked = lineCells.filter(
      (pos) => !newBoard[pos.row][pos.col].isCorner && newBoard[pos.row][pos.col].lockedInRow && newBoard[pos.row][pos.col].chip === color
    );
    const alreadyIdentified = completedRows.some(
      (seq) => seq.color === color && seq.cells.every((pos) => lineCells.some((lp) => lp.row === pos.row && lp.col === pos.col))
    );
    if (alreadyIdentified) return;
    if (nonCornerLocked.length <= 1) {
      const seqId = `seq-${color}-${startR}-${startC}-${dr}-${dc}`;
      completedRows.push({
        id: seqId,
        color,
        cells: lineCells
      });
      lineCells.forEach((pos) => {
        newBoard[pos.row][pos.col].lockedInRow = true;
        newBoard[pos.row][pos.col].rowId = seqId;
      });
    }
  }
  return { completedRows, updatedBoard: newBoard };
}

// src/utils/ai.ts
function computeAIMove(aiPlayer, board, allPlayers, difficulty) {
  for (const card of aiPlayer.hand) {
    if (isDeadCard(board, card)) {
      return {
        type: "discard_dead",
        card,
        reasoning: `Discarding dead card ${card.label} to draw a fresh card!`
      };
    }
  }
  const candidates = [];
  const opponentColors = Array.from(
    new Set(
      allPlayers.filter((p) => p.color !== aiPlayer.color).map((p) => p.color)
    )
  );
  for (const card of aiPlayer.hand) {
    const spaces = getPlayableSpaces(board, card, aiPlayer.color);
    for (const space of spaces) {
      const scoreData = evaluateMove(
        board,
        card,
        space.row,
        space.col,
        space.action,
        aiPlayer.color,
        opponentColors,
        difficulty
      );
      candidates.push({
        card,
        row: space.row,
        col: space.col,
        action: space.action,
        score: scoreData.score,
        reasoning: scoreData.reason
      });
    }
  }
  if (candidates.length === 0) {
    return {
      type: "discard_dead",
      card: aiPlayer.hand[0],
      reasoning: "No valid spaces found, cycling card."
    };
  }
  candidates.sort((a, b) => b.score - a.score);
  if (difficulty === "apprentice" && candidates.length > 2) {
    const pickIdx = Math.random() < 0.6 ? 0 : Math.floor(Math.random() * Math.min(3, candidates.length));
    const chosen = candidates[pickIdx];
    return {
      type: "move",
      card: chosen.card,
      targetRow: chosen.row,
      targetCol: chosen.col,
      action: chosen.action,
      reasoning: chosen.reasoning
    };
  }
  const best = candidates[0];
  return {
    type: "move",
    card: best.card,
    targetRow: best.row,
    targetCol: best.col,
    action: best.action,
    reasoning: best.reasoning
  };
}
function evaluateMove(board, card, row, col, action, myColor, opponentColors, difficulty) {
  if (action === "remove") {
    const targetCell = board[row][col];
    const targetColor = targetCell.chip;
    if (!targetColor) return { score: 0, reason: "Empty target" };
    const threatScore = countMaxConsecutive(board, row, col, targetColor);
    if (threatScore >= 4) {
      return { score: 9500, reason: `Clash! 1-Eyed Jack breaks opponent's 4-chip winning 5-in-a-row!` };
    }
    if (threatScore >= 3) {
      return { score: 4e3, reason: `1-Eyed Jack breaks opponent's dangerous 3-chip line!` };
    }
    return { score: 1500 + threatScore * 200, reason: `1-Eyed Jack removes opponent chip at ${row + 1},${col + 1}` };
  }
  const simulatedBoard = board.map((r) => r.map((c) => ({ ...c })));
  simulatedBoard[row][col].chip = myColor;
  const currentRows = detectFiveInARows(board).completedRows.filter((s) => s.color === myColor).length;
  const newRows = detectFiveInARows(simulatedBoard).completedRows.filter((s) => s.color === myColor).length;
  if (newRows > currentRows) {
    return { score: 2e4, reason: `Winning 5-in-a-row completed!` };
  }
  let highestOpponentThreat = 0;
  for (const oppColor of opponentColors) {
    const oppSimBoard = board.map((r) => r.map((c) => ({ ...c })));
    oppSimBoard[row][col].chip = oppColor;
    const oppCurrentSeq = detectFiveInARows(board).completedRows.filter((s) => s.color === oppColor).length;
    const oppNewSeq = detectFiveInARows(oppSimBoard).completedRows.filter((s) => s.color === oppColor).length;
    if (oppNewSeq > oppCurrentSeq) {
      highestOpponentThreat = Math.max(highestOpponentThreat, 12e3);
    } else {
      const oppLine = countMaxConsecutive(board, row, col, oppColor);
      if (oppLine >= 4) {
        highestOpponentThreat = Math.max(highestOpponentThreat, 8e3);
      } else if (oppLine >= 3) {
        highestOpponentThreat = Math.max(highestOpponentThreat, 1800);
      }
    }
  }
  if (highestOpponentThreat >= 8e3 && difficulty !== "apprentice") {
    return { score: highestOpponentThreat, reason: `Crucial block! Denies opponent's winning 5-in-a-row!` };
  }
  const myConsecutive = countMaxConsecutive(board, row, col, myColor);
  let baseScore = 0;
  if (myConsecutive >= 4) {
    baseScore = 3500;
  } else if (myConsecutive === 3) {
    baseScore = 1200;
  } else if (myConsecutive === 2) {
    baseScore = 400;
  } else {
    baseScore = 100;
  }
  if (card.jackType === "TWO_EYED") {
    if (myConsecutive >= 4 || highestOpponentThreat >= 8e3) {
      baseScore += 500;
    } else {
      baseScore -= 600;
    }
  }
  const isNearCorner = row <= 1 && (col <= 1 || col >= 8) || row >= 8 && (col <= 1 || col >= 8);
  if (isNearCorner) {
    baseScore += 180;
  }
  const distFromCenter = Math.abs(row - 4.5) + Math.abs(col - 4.5);
  baseScore += Math.max(0, 100 - distFromCenter * 10);
  baseScore += Math.floor(Math.random() * 25);
  return { score: baseScore + highestOpponentThreat, reason: `Strategic line advancement (${myConsecutive + 1} connected chips)` };
}
function countMaxConsecutive(board, r, c, color) {
  const directions = [
    [0, 1],
    // horizontal
    [1, 0],
    // vertical
    [1, 1],
    // diagonal \
    [-1, 1]
    // diagonal /
  ];
  let maxLen = 0;
  for (const [dr, dc] of directions) {
    let len = 1;
    let step = 1;
    while (true) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr < 0 || nr >= 10 || nc < 0 || nc >= 10) break;
      const cell = board[nr][nc];
      if (cell.isCorner || cell.chip === color) {
        len++;
        step++;
      } else {
        break;
      }
    }
    step = 1;
    while (true) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr < 0 || nr >= 10 || nc < 0 || nc >= 10) break;
      const cell = board[nr][nc];
      if (cell.isCorner || cell.chip === color) {
        len++;
        step++;
      } else {
        break;
      }
    }
    if (len > maxLen) {
      maxLen = len;
    }
  }
  return maxLen;
}

// src/utils/botChatReplies.ts
var FALLBACK_BOT_NAMES = {
  COLOR_CLASH: ["Mia", "Noah", "Emma", "Leo"],
  STAY_ALIVE: ["Viper AI", "Nova AI", "Blaze AI", "Rex Bot"],
  FIVE_IN_A_ROW: ["Captain Zap", "Blaze Viper", "Lady Nova", "King of Spades"],
  DONKEY: ["Leo", "Zara", "Kai", "Ace Guard"]
};
var GENERAL_REPLIES = {
  COLOR_CLASH: [
    { emojiId: "cool", text: "Watch out for my next +2!" },
    { emojiId: "laugh", text: "Haha, nice card play!" },
    { emojiId: "star", text: "Wait until you see my Wild card!" },
    { emojiId: "think", text: "Hmm, plotting a big Reverse..." },
    { emojiId: "crown", text: "This table is heating up!" }
  ],
  STAY_ALIVE: [
    { emojiId: "shock", text: "Careful\u2014the total is getting close to 21!" },
    { emojiId: "cool", text: "My 5 A-L-I-V-E lives are safe!" },
    { emojiId: "secret", text: "Hope you are ready for a Bomb card!" },
    { emojiId: "laugh", text: "Haha, barely survived that round!" },
    { emojiId: "star", text: "Staying alive like a pro!" }
  ],
  FIVE_IN_A_ROW: [
    { emojiId: "think", text: "I see that diagonal you are building!" },
    { emojiId: "cool", text: "Saving my Two-Eyed Jack for the win!" },
    { emojiId: "star", text: "Great spot on the 10\xD710 board!" },
    { emojiId: "secret", text: "Watch out for a One-Eyed Jack!" },
    { emojiId: "trophy", text: "First to 5-in-a-Row takes it!" }
  ],
  DONKEY: [
    { emojiId: "laugh", text: "Hee-Haw! Watch out for a Cutting Card!" },
    { emojiId: "cool", text: "Following suit like a champion!" },
    { emojiId: "shock", text: "Do NOT make me pick up this pile!" },
    { emojiId: "secret", text: "I am shedding my high cards fast!" },
    { emojiId: "crown", text: "Ace of Spades energy right there!" }
  ]
};
function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}
function buildBotChatReply(game, userMessage, seatedBotNames) {
  const validBots = (seatedBotNames || []).filter((n) => n && n.trim().length > 0);
  const pool = validBots.length > 0 ? validBots : FALLBACK_BOT_NAMES[game];
  const senderName = pickRandom(pool);
  const lower = userMessage.toLowerCase();
  const emojiMatch = userMessage.match(/^\[EMOJI:([a-z0-9_]+)\]/i);
  const emojiId = emojiMatch ? emojiMatch[1].toLowerCase() : "";
  let reply;
  if (/\b(hi|hello|hey|yo|sup|welcome)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: "love", text: "Hey! Good luck and have fun!" },
      { emojiId: "cool", text: "Welcome to the table! Ready to play?" },
      { emojiId: "star", text: "Hello! Let the best hero win!" }
    ]);
  } else if (emojiId === "heart_spade" || emojiId === "trophy" || emojiId === "win" || emojiId === "crown" || /\b(gg|good game|well played|nice move|great partner|awesome)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: "heart_spade", text: "GG! Well played!" },
      { emojiId: "trophy", text: "Thanks! Great match so far!" },
      { emojiId: "cool", text: "Right back at you, sharp move!" }
    ]);
  } else if (emojiId === "sleep" || /\b(hurry|fast|slow|wait|your turn)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: "think", text: "On it! Making my move right now!" },
      { emojiId: "cool", text: "Patience\u2014genius takes a second!" },
      { emojiId: "laugh", text: "Haha, speeding it up!" }
    ]);
  } else if (emojiId === "laugh" || emojiId === "rofl" || /\b(haha|lol|lmao|hehe|funny|gotcha)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: "rofl", text: "Haha! Just wait till my next turn!" },
      { emojiId: "shock", text: "Don\u2019t laugh yet\u2014comeback incoming!" },
      { emojiId: "cool", text: "Alright, that was pretty funny!" }
    ]);
  } else if (emojiId === "angry" || emojiId === "cry" || emojiId === "plead" || /\b(mad|angry|unfair|ouch|nooo|please|gentle|sorry)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: "plead", text: "No hard feelings\u2014just playing my hand!" },
      { emojiId: "laugh", text: "All fair in card night!" },
      { emojiId: "love", text: "Shake it off, you\u2019ve got this!" }
    ]);
  } else if (emojiId === "shock" || /\b(no way|wow|what|watch out|omg|whoa)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: "cool", text: "All part of the master plan!" },
      { emojiId: "star", text: "Told you to expect surprises!" },
      { emojiId: "laugh", text: "Wild twist, right?!" }
    ]);
  } else if (emojiId === "secret" || emojiId === "think") {
    reply = pickRandom([
      { emojiId: "shock", text: "Uh oh\u2026 what are you planning?!" },
      { emojiId: "think", text: "I\u2019ve got a counter ready for that!" },
      { emojiId: "cool", text: "Two can play mind games!" }
    ]);
  } else if (emojiId === "love" || /\b(love|thanks|thank you|thx|nice)\b/.test(lower)) {
    reply = pickRandom([
      { emojiId: "love", text: "Love this game night energy!" },
      { emojiId: "star", text: "Cheers! Best table in the arcade!" }
    ]);
  } else {
    reply = pickRandom(GENERAL_REPLIES[game]);
  }
  return {
    senderName,
    text: `[EMOJI:${reply.emojiId}] ${reply.text}`
  };
}

// src/utils/stayAliveEngine.ts
var BOT_HERO_NAMES = [
  "Captain Zap",
  "Blaze Viper",
  "Lady Nova",
  "Professor Boom",
  "Turbo Rex"
];
var PLAYER_COLORS = [
  "blue",
  "red",
  "green",
  "amber",
  "purple",
  "cyan"
];
function createStayAliveDeck() {
  const deck = [];
  let counter = 1;
  const addCards = (count, type, value, label, subLabel, color) => {
    for (let i = 0; i < count; i++) {
      deck.push({
        id: `fa_${counter++}_${Math.random().toString(36).slice(2, 6)}`,
        type,
        value,
        label,
        subLabel,
        color
      });
    }
  };
  addCards(8, "number", 0, "0", "SAFE ZERO", "from-cyan-400 to-blue-600");
  addCards(8, "number", 1, "1", "NUMBER 1", "from-emerald-400 to-green-600");
  addCards(8, "number", 2, "2", "NUMBER 2", "from-lime-400 to-emerald-600");
  addCards(8, "number", 3, "3", "NUMBER 3", "from-amber-400 to-yellow-600");
  addCards(8, "number", 4, "4", "NUMBER 4", "from-orange-400 to-amber-600");
  addCards(7, "number", 5, "5", "NUMBER 5", "from-orange-500 to-red-600");
  addCards(6, "number", 6, "6", "NUMBER 6", "from-rose-500 to-red-700");
  addCards(4, "number", 7, "7", "NUMBER 7", "from-red-600 to-rose-900");
  addCards(4, "wild_0", 0, "= 0", "TOTAL = 0", "from-sky-400 via-blue-500 to-indigo-700");
  addCards(4, "wild_10", 0, "= 10", "TOTAL = 10", "from-violet-400 via-purple-600 to-indigo-800");
  addCards(3, "wild_21", 0, "= 21", "TOTAL = 21", "from-fuchsia-500 via-pink-600 to-rose-800");
  addCards(6, "wild_skip", 0, "SKIP", "SKIP NEXT", "from-amber-400 via-orange-500 to-red-600");
  addCards(5, "wild_reverse", 0, "REVERSE", "REVERSE", "from-teal-400 via-emerald-500 to-green-700");
  addCards(6, "wild_pass", 0, "PASS", "PASS ME BY", "from-indigo-400 via-blue-600 to-slate-800");
  addCards(5, "wild_draw1", 0, "DRAW 1", "OTHERS +1", "from-pink-500 via-rose-600 to-red-800");
  addCards(4, "wild_draw2", 0, "DRAW 2", "OTHERS +2", "from-red-500 via-rose-700 to-purple-900");
  addCards(3, "wild_redeal", 0, "RE-DEAL", "RE-DEAL", "from-yellow-300 via-amber-500 to-orange-700");
  addCards(4, "wild_bomb", 0, "BOMB", "DROP 0!", "from-slate-800 via-red-950 to-black");
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
function isCardSafeToPlay(card, runningTotal) {
  if (card.type !== "number") {
    return true;
  }
  return runningTotal + card.value <= 21;
}
function getHandNumberSum(hand) {
  return hand.reduce((sum, card) => card.type === "number" ? sum + card.value : sum, 0);
}
function getNextActivePlayerIndex(players, currentIndex, direction, steps = 1) {
  const total = players.length;
  if (total === 0) return 0;
  let idx = currentIndex;
  let remainingSteps = steps;
  let safety = 0;
  while (remainingSteps > 0 && safety < total * 3) {
    idx = (idx + direction + total) % total;
    if (!players[idx].eliminated) {
      remainingSteps--;
    }
    safety++;
  }
  return idx;
}
function chooseBotAction(bot, runningTotal, context) {
  const difficulty = context?.difficulty || bot.botDifficulty || "medium";
  const safeCards = bot.hand.filter((c) => isCardSafeToPlay(c, runningTotal));
  if (safeCards.length === 0) {
    if (bot.hand.length > 1) {
      const sortedBust = [...bot.hand].sort((a, b) => b.value - a.value);
      return { action: "play", card: sortedBust[0] };
    }
    return { action: "bust" };
  }
  if (bot.hand.length === 1) {
    return { action: "play", card: safeCards[0] };
  }
  const safeNumberCards = safeCards.filter((c) => c.type === "number");
  const wildCards = safeCards.filter((c) => c.type !== "number");
  const zeroCards = safeNumberCards.filter((c) => c.value === 0);
  const nonZeroSafeNumbers = safeNumberCards.filter((c) => c.value > 0);
  if (difficulty === "easy") {
    if (Math.random() < 0.35) {
      const randomIdx = Math.floor(Math.random() * safeCards.length);
      return { action: "play", card: safeCards[randomIdx] };
    }
    if (safeNumberCards.length > 0) {
      const sortedAsc = [...safeNumberCards].sort((a, b) => a.value - b.value);
      const pickIdx = Math.min(sortedAsc.length - 1, Math.floor(Math.random() * 2));
      return { action: "play", card: sortedAsc[pickIdx] };
    }
    const randomWild = wildCards[Math.floor(Math.random() * wildCards.length)];
    return { action: "play", card: randomWild || safeCards[0] };
  }
  if (difficulty === "hard") {
    const players = context?.players || [];
    const currentIdx = context?.activePlayerIndex ?? 0;
    const dir = context?.direction ?? 1;
    const isTeamMode = context?.variant === "team";
    const myTeam = bot.team || "ALPHA";
    const discardPile = context?.discardPile || [];
    const nextIdx = players.length > 0 ? getNextActivePlayerIndex(players, currentIdx, dir, 1) : -1;
    const skipTargetIdx = players.length > 0 ? getNextActivePlayerIndex(players, currentIdx, dir, 2) : -1;
    const nextPlayer = nextIdx >= 0 ? players[nextIdx] : null;
    const skipTargetPlayer = skipTargetIdx >= 0 ? players[skipTargetIdx] : null;
    const isNextOpponent = nextPlayer !== null && (!isTeamMode || (nextPlayer.team || "OMEGA") !== myTeam);
    const isSkipTargetTeammate = isTeamMode && skipTargetPlayer !== null && (skipTargetPlayer.team || "ALPHA") === myTeam && skipTargetPlayer.id !== bot.id;
    const discardedZeros = discardPile.filter((c) => c.type === "number" && c.value === 0).length;
    const zeroslikelyScarce = discardedZeros + zeroCards.length >= 4;
    if (isSkipTargetTeammate && skipTargetPlayer && skipTargetPlayer.hand.length <= 2 && runningTotal <= 13) {
      const skipCard = wildCards.find((c) => c.type === "wild_skip");
      if (skipCard) {
        return { action: "play", card: skipCard };
      }
    }
    const dangerousOpponents = players.filter(
      (p) => !p.eliminated && p.id !== bot.id && (!isTeamMode || (p.team || "OMEGA") !== myTeam) && p.hand.length <= 2
    );
    if (dangerousOpponents.length > 0) {
      const draw2 = wildCards.find((c) => c.type === "wild_draw2");
      if (draw2) return { action: "play", card: draw2 };
      const draw1 = wildCards.find((c) => c.type === "wild_draw1");
      if (draw1) return { action: "play", card: draw1 };
      const redeal = wildCards.find((c) => c.type === "wild_redeal");
      const teammateLowCards = isTeamMode && players.some(
        (p) => !p.eliminated && p.id !== bot.id && p.team === myTeam && p.hand.length <= 2
      );
      if (redeal && bot.hand.length >= 4 && !teammateLowCards) {
        return { action: "play", card: redeal };
      }
      if (isNextOpponent && runningTotal < 20) {
        const wild21 = wildCards.find((c) => c.type === "wild_21");
        if (wild21) return { action: "play", card: wild21 };
      }
    }
    const bombCard = wildCards.find((c) => c.type === "wild_bomb");
    if (bombCard) {
      const teammate = isTeamMode ? players.find((p) => !p.eliminated && p.id !== bot.id && p.team === myTeam) : null;
      const myTeamLives = context?.teamLives ? context.teamLives[myTeam] : bot.lives;
      if ((zeroslikelyScarce || nonZeroSafeNumbers.length === 0) && (!isTeamMode || myTeamLives > 1 || teammate && teammate.hand.length >= 6)) {
        return { action: "play", card: bombCard };
      }
    }
    if (isNextOpponent && runningTotal <= 14 && nonZeroSafeNumbers.length <= 1) {
      const wild21 = wildCards.find((c) => c.type === "wild_21");
      if (wild21) return { action: "play", card: wild21 };
    }
    if (nonZeroSafeNumbers.length > 0) {
      const sortedDesc = [...nonZeroSafeNumbers].sort((a, b) => b.value - a.value);
      return { action: "play", card: sortedDesc[0] };
    }
    if (wildCards.length > 0) {
      const filteredWilds = wildCards.filter((w) => {
        if (w.type === "wild_redeal" && bot.hand.length <= 2 && wildCards.length > 1) {
          return false;
        }
        if (isTeamMode && w.type === "wild_skip" && runningTotal >= 17 && wildCards.length > 1) {
          return false;
        }
        return true;
      });
      const candidateWilds = filteredWilds.length > 0 ? filteredWilds : wildCards;
      const priorityOrder = isTeamMode ? [
        "wild_21",
        "wild_draw2",
        "wild_draw1",
        "wild_pass",
        "wild_reverse",
        "wild_bomb",
        "wild_10",
        "wild_0",
        "wild_skip",
        "wild_redeal"
      ] : [
        "wild_21",
        "wild_draw2",
        "wild_draw1",
        "wild_bomb",
        "wild_skip",
        "wild_reverse",
        "wild_pass",
        "wild_10",
        "wild_0",
        "wild_redeal"
      ];
      const sortedWilds = [...candidateWilds].sort(
        (a, b) => priorityOrder.indexOf(a.type) - priorityOrder.indexOf(b.type)
      );
      return { action: "play", card: sortedWilds[0] };
    }
    if (zeroCards.length > 0) {
      return { action: "play", card: zeroCards[0] };
    }
    return { action: "play", card: safeCards[0] };
  }
  if (nonZeroSafeNumbers.length > 0) {
    const sortedDesc = [...nonZeroSafeNumbers].sort((a, b) => b.value - a.value);
    return { action: "play", card: sortedDesc[0] };
  }
  if (zeroCards.length >= 2) {
    return { action: "play", card: zeroCards[0] };
  }
  if (wildCards.length > 0) {
    const priorityOrder = [
      "wild_21",
      "wild_draw2",
      "wild_draw1",
      "wild_bomb",
      "wild_skip",
      "wild_reverse",
      "wild_pass",
      "wild_10",
      "wild_0",
      "wild_redeal"
    ];
    const sortedWilds = [...wildCards].sort(
      (a, b) => priorityOrder.indexOf(a.type) - priorityOrder.indexOf(b.type)
    );
    return { action: "play", card: sortedWilds[0] };
  }
  if (zeroCards.length > 0) {
    return { action: "play", card: zeroCards[0] };
  }
  return { action: "play", card: safeCards[0] };
}
function evaluateWinner(players, variant, teamLives) {
  if (variant === "team") {
    if (teamLives.ALPHA <= 0) {
      const team2Names = players.filter((p) => p.team === "OMEGA").map((p) => p.name).join(" & ");
      return {
        id: "TEAM_OMEGA",
        name: `TEAM 2 (${team2Names || "OMEGA"})`,
        reason: "Team 1 flipped all 5 shared A-L-I-V-E cards and was eliminated!",
        team: "OMEGA"
      };
    }
    if (teamLives.OMEGA <= 0) {
      const team1Names = players.filter((p) => p.team === "ALPHA").map((p) => p.name).join(" & ");
      return {
        id: "TEAM_ALPHA",
        name: `TEAM 1 (${team1Names || "ALPHA"})`,
        reason: "Team 2 flipped all 5 shared A-L-I-V-E cards and was eliminated!",
        team: "ALPHA"
      };
    }
    return null;
  }
  const eliminatedPlayers = players.filter((p) => p.eliminated || p.lives <= 0);
  const alivePlayers = players.filter((p) => !p.eliminated && p.lives > 0);
  if (variant === "sudden-death" && eliminatedPlayers.length > 0 && alivePlayers.length > 0) {
    const sorted = [...alivePlayers].sort((a, b) => {
      const sumA = getHandNumberSum(a.hand);
      const sumB = getHandNumberSum(b.hand);
      if (sumA !== sumB) return sumA - sumB;
      return b.lives - a.lives;
    });
    const best = sorted[0];
    const bestSum = getHandNumberSum(best.hand);
    return {
      id: best.id,
      name: best.name,
      reason: `Sudden Death Triggered! Won with lowest hand number sum (${bestSum} pts)!`
    };
  }
  if (alivePlayers.length === 1) {
    return {
      id: alivePlayers[0].id,
      name: alivePlayers[0].name,
      reason: `Last Hero Standing with ${alivePlayers[0].lives} ALIVE ${alivePlayers[0].lives === 1 ? "life" : "lives"} remaining!`
    };
  }
  return null;
}

// src/utils/stayAliveStateMachine.ts
function makeVfx(title, type, subtitle) {
  return {
    id: `fa_vfx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    subtitle,
    type
  };
}
function appendLog(state, entry) {
  state.actionLog = [entry, ...state.actionLog].slice(0, 25);
}
function drawFromDeck(state) {
  if (state.deck.length === 0 && state.discardPile.length > 1) {
    const top = state.discardPile.pop();
    state.deck = [...state.discardPile];
    state.discardPile = [top];
    for (let i = state.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.deck[i], state.deck[j]] = [state.deck[j], state.deck[i]];
    }
  }
  const card = state.deck.shift() || null;
  state.deckCount = state.deck.length;
  return card;
}
function deductTeamLife(state, team, count = 1) {
  state.teamLives[team] = Math.max(0, state.teamLives[team] - count);
  state.players.forEach((p) => {
    if ((p.team || "ALPHA") === team) {
      p.lives = state.teamLives[team];
      if (p.lives <= 0) {
        p.eliminated = true;
      }
    }
  });
}
function deductLife(state, player) {
  if (state.variant === "team") {
    const team = player.team || "ALPHA";
    deductTeamLife(state, team, 1);
  } else {
    player.lives = Math.max(0, player.lives - 1);
    if (player.lives <= 0) {
      player.eliminated = true;
    }
  }
}
function arrangePlayersForVariant(players, variant, botDifficulty) {
  if (variant !== "team") {
    return players.map((p, idx) => ({
      ...p,
      botDifficulty: p.botDifficulty || botDifficulty,
      avatarColor: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      team: idx % 2 === 0 ? "ALPHA" : "OMEGA"
    }));
  }
  const pool = [...players].slice(0, 4);
  const usedNames = new Set(pool.map((p) => p.name));
  while (pool.length < 4) {
    const idx = pool.length;
    const botName = BOT_HERO_NAMES.find((n) => !usedNames.has(n)) || `Hero Bot ${idx + 1}`;
    usedNames.add(botName);
    pool.push({
      id: `team_bot_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
      name: botName,
      isBot: true,
      botDifficulty,
      lives: 5,
      hand: [],
      avatarColor: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      team: idx % 2 === 0 ? "ALPHA" : "OMEGA",
      eliminated: false,
      connected: true
    });
  }
  const seatColors = ["blue", "red", "cyan", "amber"];
  return pool.map((p, idx) => {
    const team = idx % 2 === 0 ? "ALPHA" : "OMEGA";
    return {
      ...p,
      botDifficulty: p.botDifficulty || botDifficulty,
      avatarColor: seatColors[idx % 4],
      team
    };
  });
}
function startStayAliveMatch(roomId, hostId, players, variant, botDifficulty = "medium") {
  const deck = createStayAliveDeck();
  const arranged = arrangePlayersForVariant(players, variant, botDifficulty);
  const initializedPlayers = arranged.map((p) => {
    const hand = deck.splice(0, 10);
    return {
      ...p,
      lives: 5,
      eliminated: false,
      hand
    };
  });
  const isTeam = variant === "team";
  return {
    roomId,
    hostId,
    status: "PLAYING",
    variant,
    botDifficulty,
    players: initializedPlayers,
    activePlayerIndex: 0,
    direction: 1,
    runningTotal: 0,
    teamLives: { ALPHA: 5, OMEGA: 5 },
    deck,
    discardPile: [],
    deckCount: deck.length,
    topDiscard: null,
    lastPlayedBy: null,
    bombReport: null,
    roundNumber: 1,
    actionLog: [
      isTeam ? `2vs2 Team Match Started! Team 1 (${initializedPlayers[0]?.name} & ${initializedPlayers[2]?.name}) vs Team 2 (${initializedPlayers[1]?.name} & ${initializedPlayers[3]?.name}) \u2022 10 private cards each & 5 Shared A-L-I-V-E lives per team!` : `Round 1 started! Each player received 10 cards and 5 A-L-I-V-E lives.`
    ],
    lastVfx: makeVfx(
      isTeam ? "2VS2 TEAM CLASH!" : "DEAL IN!",
      "round",
      isTeam ? "5 Shared Team Lives \u2022 Keep Total \u2264 21!" : "5 Lives \u2022 Keep Total \u2264 21!"
    ),
    winner: null
  };
}
function startNextRound(state, roundWinner, customReason) {
  state.roundNumber += 1;
  state.runningTotal = 0;
  state.direction = 1;
  state.deck = createStayAliveDeck();
  state.discardPile = [];
  state.topDiscard = null;
  state.bombReport = null;
  state.players.forEach((p) => {
    if (!p.eliminated && p.lives > 0) {
      p.hand = state.deck.splice(0, 10);
    } else {
      p.hand = [];
    }
  });
  state.deckCount = state.deck.length;
  const winnerIdx = state.players.findIndex((p) => p.id === roundWinner.id);
  state.activePlayerIndex = winnerIdx >= 0 && !state.players[winnerIdx].eliminated ? winnerIdx : getNextActivePlayerIndex(state.players, 0, 1, 1);
  const isTeam = state.variant === "team";
  const winnerTeamNum = (roundWinner.team || "ALPHA") === "ALPHA" ? "1" : "2";
  const opposingTeamNum = winnerTeamNum === "1" ? "2" : "1";
  const logMsg = customReason || (isTeam ? `\u{1F525} ${roundWinner.name} (Team ${winnerTeamNum}) shed their last card! Opposing Team ${opposingTeamNum} flipped 1 shared A-L-I-V-E card! Round ${state.roundNumber} dealt.` : `\u{1F525} ${roundWinner.name} emptied their hand! All other players lost 1 ALIVE life! Round ${state.roundNumber} dealt.`);
  appendLog(state, logMsg);
  state.lastVfx = makeVfx(
    "ROUND WON!",
    "wham",
    isTeam ? `${roundWinner.name} (Team ${winnerTeamNum}) went out! Team ${opposingTeamNum} -1 Life! Round ${state.roundNumber}` : `${roundWinner.name} went out! Everyone else -1 Life! Round ${state.roundNumber}`
  );
  return state;
}
function applyPlayCard(inputState, playerId, cardId) {
  const state = structuredClone(inputState);
  if (state.status !== "PLAYING") return state;
  const activePlayerIndex = state.activePlayerIndex;
  const activePlayer = state.players[activePlayerIndex];
  if (!activePlayer || activePlayer.id !== playerId) return state;
  const cardIdx = activePlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return state;
  const card = activePlayer.hand[cardIdx];
  const previousTotal = state.runningTotal;
  state.bombReport = null;
  if (card.type === "number" && !isCardSafeToPlay(card, state.runningTotal)) {
    activePlayer.hand.splice(cardIdx, 1);
    state.discardPile.push(card);
    state.topDiscard = card;
    if (activePlayer.hand.length === 0) {
      const penaltyCard = drawFromDeck(state);
      if (penaltyCard) {
        activePlayer.hand.push(penaltyCard);
      }
    }
    state.lastPlayedBy = {
      playerId: activePlayer.id,
      playerName: activePlayer.name,
      playerIndex: activePlayerIndex,
      team: activePlayer.team,
      card,
      isBust: true,
      previousTotal,
      newTotal: 0,
      timestamp: Date.now()
    };
    return applyPlayerBustInternal(
      state,
      activePlayer,
      `pushed total to ${previousTotal + card.value} (>21) with ${card.value}`
    );
  }
  activePlayer.hand.splice(cardIdx, 1);
  state.discardPile.push(card);
  state.topDiscard = card;
  let stepsToAdvance = 1;
  let reversedDirection = false;
  switch (card.type) {
    case "number": {
      state.runningTotal += card.value;
      appendLog(
        state,
        `${activePlayer.name} played Number ${card.value} \u2192 Total is now ${state.runningTotal}.`
      );
      if (state.runningTotal >= 19) {
        state.lastVfx = makeVfx(
          `TOTAL ${state.runningTotal}!`,
          "wild",
          "DANGER ZONE! Next player watch out!"
        );
      } else {
        state.lastVfx = null;
      }
      break;
    }
    case "wild_0": {
      state.runningTotal = 0;
      appendLog(state, `${activePlayer.name} played [= 0]! Running Total reset to 0!`);
      state.lastVfx = makeVfx("RESET = 0!", "wild", `${activePlayer.name} cooled the total to 0!`);
      break;
    }
    case "wild_10": {
      state.runningTotal = 10;
      appendLog(state, `${activePlayer.name} played [= 10]! Running Total set to 10!`);
      state.lastVfx = makeVfx("TOTAL = 10!", "wild", `${activePlayer.name} set the count to 10!`);
      break;
    }
    case "wild_21": {
      state.runningTotal = 21;
      appendLog(state, `${activePlayer.name} slammed [= 21]! Running Total maxed at 21!`);
      state.lastVfx = makeVfx("MAX 21!", "wild", `${activePlayer.name} pushed total to 21!`);
      break;
    }
    case "wild_skip": {
      stepsToAdvance = 2;
      appendLog(state, `${activePlayer.name} played SKIP! Next player is skipped!`);
      state.lastVfx = makeVfx("SKIPPED!", "wild", `${activePlayer.name} leaped over the next player!`);
      break;
    }
    case "wild_reverse": {
      const activeCount = state.players.filter((p) => !p.eliminated).length;
      state.direction = state.direction * -1;
      reversedDirection = true;
      if (activeCount <= 2) {
        stepsToAdvance = 2;
      }
      appendLog(
        state,
        `${activePlayer.name} played REVERSE! Turn order flipped to ${state.direction === 1 ? "Clockwise \u21BB" : "Counter-Clockwise \u21BA"}!`
      );
      state.lastVfx = makeVfx(
        "REVERSE! \u21BA",
        "wild",
        `Turn direction flipped to ${state.direction === 1 ? "Clockwise \u21BB" : "Counter-Clockwise \u21BA"}!`
      );
      break;
    }
    case "wild_pass": {
      appendLog(state, `${activePlayer.name} played PASS ME BY! Dodged the count safely!`);
      state.lastVfx = makeVfx("PASS ME BY!", "wild", `${activePlayer.name} dodged the turn!`);
      break;
    }
    case "wild_draw1":
    case "wild_draw2": {
      const drawCount = card.type === "wild_draw2" ? 2 : 1;
      state.players.forEach((p) => {
        if (p.id !== activePlayer.id && !p.eliminated) {
          for (let i = 0; i < drawCount; i++) {
            const drawn = drawFromDeck(state);
            if (drawn) p.hand.push(drawn);
          }
        }
      });
      appendLog(
        state,
        `${activePlayer.name} played DRAW ${drawCount}! All other players drew +${drawCount} card${drawCount > 1 ? "s" : ""}!`
      );
      state.lastVfx = makeVfx(
        `DRAW +${drawCount}!`,
        "wham",
        `All other players forced to draw +${drawCount}!`
      );
      break;
    }
    case "wild_redeal": {
      if (activePlayer.hand.length > 0) {
        const pooledCards = [];
        const alivePlayers = state.players.filter((p) => !p.eliminated);
        alivePlayers.forEach((p) => {
          pooledCards.push(...p.hand);
          p.hand = [];
        });
        for (let i = pooledCards.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pooledCards[i], pooledCards[j]] = [pooledCards[j], pooledCards[i]];
        }
        let dealIdx = getNextActivePlayerIndex(
          state.players,
          state.activePlayerIndex,
          state.direction,
          1
        );
        while (pooledCards.length > 0) {
          const cardToDeal = pooledCards.pop();
          state.players[dealIdx].hand.push(cardToDeal);
          dealIdx = getNextActivePlayerIndex(state.players, dealIdx, state.direction, 1);
        }
      }
      state.runningTotal = 0;
      appendLog(
        state,
        `${activePlayer.name} played RE-DEAL! All hands shuffled & redistributed! Total = 0!`
      );
      state.lastVfx = makeVfx(
        "RE-DEAL!",
        "round",
        "All hands shuffled together & Running Total = 0!"
      );
      break;
    }
    case "wild_bomb": {
      state.runningTotal = 0;
      const bombedVictims = [];
      const defusedPlayers = [];
      const bombReport = [];
      const teamLifeLosses = { ALPHA: 0, OMEGA: 0 };
      const totalPlayers = state.players.length;
      for (let offset = 1; offset < totalPlayers; offset++) {
        const checkIdx = (activePlayerIndex + offset * state.direction + totalPlayers * 4) % totalPlayers;
        const p = state.players[checkIdx];
        if (!p || p.id === activePlayer.id || p.eliminated) continue;
        const zeroIndex = p.hand.findIndex((c) => c.type === "number" && c.value === 0);
        if (zeroIndex !== -1) {
          const [discardedZero] = p.hand.splice(zeroIndex, 1);
          state.discardPile.push(discardedZero);
          defusedPlayers.push(p.name);
          bombReport.push({
            playerId: p.id,
            playerName: p.name,
            team: p.team,
            defused: true
          });
        } else {
          const pTeam = p.team || "ALPHA";
          teamLifeLosses[pTeam] += 1;
          deductLife(state, p);
          bombedVictims.push(
            state.variant === "team" ? `${p.name} (Team ${pTeam === "ALPHA" ? "1" : "2"})` : p.name
          );
          bombReport.push({
            playerId: p.id,
            playerName: p.name,
            team: p.team,
            defused: false
          });
        }
      }
      state.bombReport = bombReport;
      let summary = "";
      if (bombedVictims.length > 0) {
        if (state.variant === "team") {
          const lossParts = [];
          if (teamLifeLosses.ALPHA > 0) {
            lossParts.push(`Team 1 lost ${teamLifeLosses.ALPHA} life${teamLifeLosses.ALPHA > 1 ? "s" : ""}`);
          }
          if (teamLifeLosses.OMEGA > 0) {
            lossParts.push(`Team 2 lost ${teamLifeLosses.OMEGA} life${teamLifeLosses.OMEGA > 1 ? "s" : ""}`);
          }
          summary = `${bombedVictims.join(", ")} had no '0' \u2192 ${lossParts.join(" & ")}!`;
        } else {
          summary = `${bombedVictims.join(", ")} had no '0' and lost 1 ALIVE life!`;
        }
      } else {
        summary = `Everyone defused the Bomb with a '0' card!`;
      }
      appendLog(state, `\u{1F4A3} ${activePlayer.name} dropped a BOMB! ${summary} Total reset to 0.`);
      state.lastVfx = makeVfx("KABOOM!", "kaboom", summary);
      break;
    }
  }
  state.lastPlayedBy = {
    playerId: activePlayer.id,
    playerName: activePlayer.name,
    playerIndex: activePlayerIndex,
    team: activePlayer.team,
    card,
    isBust: false,
    previousTotal,
    newTotal: state.runningTotal,
    reversedDirection,
    timestamp: Date.now()
  };
  let winCheck = evaluateWinner(state.players, state.variant, state.teamLives);
  if (winCheck) {
    state.status = "GAME_OVER";
    state.winner = winCheck;
    state.lastVfx = makeVfx("VICTORY!", "victory", `${winCheck.name} wins! ${winCheck.reason}`);
    appendLog(state, `\u{1F3C6} ${winCheck.name} won the match! (${winCheck.reason})`);
    return state;
  }
  const playerWhoWentOut = activePlayer.hand.length === 0 ? activePlayer : state.players.find((p) => !p.eliminated && p.hand.length === 0);
  if (playerWhoWentOut) {
    if (state.variant === "team") {
      const winningTeam = playerWhoWentOut.team || "ALPHA";
      const opposingTeam = winningTeam === "ALPHA" ? "OMEGA" : "ALPHA";
      deductTeamLife(state, opposingTeam, 1);
    } else {
      state.players.forEach((p) => {
        if (p.id !== playerWhoWentOut.id && !p.eliminated) {
          deductLife(state, p);
        }
      });
    }
    winCheck = evaluateWinner(state.players, state.variant, state.teamLives);
    if (winCheck) {
      state.status = "GAME_OVER";
      state.winner = winCheck;
      state.lastVfx = makeVfx("VICTORY!", "victory", `${winCheck.name} wins! ${winCheck.reason}`);
      appendLog(state, `\u{1F3C6} ${winCheck.name} won the match! (${winCheck.reason})`);
      return state;
    }
    return startNextRound(state, playerWhoWentOut);
  }
  state.activePlayerIndex = getNextActivePlayerIndex(
    state.players,
    state.activePlayerIndex,
    state.direction,
    stepsToAdvance
  );
  return state;
}
function applyPlayerBustInternal(state, activePlayer, reasonDetail) {
  deductLife(state, activePlayer);
  state.runningTotal = 0;
  const isTeam = state.variant === "team";
  const teamNum = (activePlayer.team || "ALPHA") === "ALPHA" ? "1" : "2";
  const bubbleWord = Math.random() > 0.5 ? "WHAM!" : "OOF!";
  appendLog(
    state,
    isTeam ? `\u{1F4A5} ${activePlayer.name} (Team ${teamNum}) went over 21 (${reasonDetail})! Team ${teamNum} flipped 1 shared A-L-I-V-E card (${activePlayer.lives}/5 left). Total reset to 0!` : `\u{1F4A5} ${activePlayer.name} BUSTED (${reasonDetail})! Lost 1 ALIVE life (${activePlayer.lives}/5 left). Total reset to 0!`
  );
  state.lastVfx = makeVfx(
    bubbleWord,
    bubbleWord === "WHAM!" ? "wham" : "oof",
    isTeam ? `${activePlayer.name} went over 21! Team ${teamNum} -1 Shared Life \u2022 Total = 0` : `${activePlayer.name} busted over 21 & lost 1 ALIVE life! Total = 0`
  );
  const winCheck = evaluateWinner(state.players, state.variant, state.teamLives);
  if (winCheck) {
    state.status = "GAME_OVER";
    state.winner = winCheck;
    state.lastVfx = makeVfx("VICTORY!", "victory", `${winCheck.name} wins! ${winCheck.reason}`);
    appendLog(state, `\u{1F3C6} ${winCheck.name} won the match! (${winCheck.reason})`);
    return state;
  }
  state.activePlayerIndex = getNextActivePlayerIndex(
    state.players,
    state.activePlayerIndex,
    state.direction,
    1
  );
  return state;
}
function applyPlayerBust(inputState, playerId) {
  const state = structuredClone(inputState);
  if (state.status !== "PLAYING") return state;
  const activePlayerIndex = state.activePlayerIndex;
  const activePlayer = state.players[activePlayerIndex];
  if (!activePlayer || activePlayer.id !== playerId) return state;
  const previousTotal = state.runningTotal;
  let discardedBustCard = null;
  if (activePlayer.hand.length >= 1) {
    let highestIdx = 0;
    for (let i = 1; i < activePlayer.hand.length; i++) {
      if (activePlayer.hand[i].value > activePlayer.hand[highestIdx].value) {
        highestIdx = i;
      }
    }
    const [removed] = activePlayer.hand.splice(highestIdx, 1);
    discardedBustCard = removed;
    state.discardPile.push(removed);
    state.topDiscard = removed;
    if (activePlayer.hand.length === 0) {
      const penaltyCard = drawFromDeck(state);
      if (penaltyCard) {
        activePlayer.hand.push(penaltyCard);
      }
    }
  }
  state.lastPlayedBy = {
    playerId: activePlayer.id,
    playerName: activePlayer.name,
    playerIndex: activePlayerIndex,
    team: activePlayer.team,
    card: discardedBustCard,
    isBust: true,
    previousTotal,
    newTotal: 0,
    timestamp: Date.now()
  };
  return applyPlayerBustInternal(
    state,
    activePlayer,
    discardedBustCard ? `pushed total to ${previousTotal + discardedBustCard.value} (>21) with ${discardedBustCard.value}` : "no playable card \u2264 21"
  );
}

// src/utils/colorClashLogic.ts
var COLOR_CLASH_COLORS = ["red", "yellow", "green", "blue"];
var COLOR_CLASH_CHARACTER_AVATARS = [
  {
    id: "alex",
    name: "Alex",
    gender: "male",
    imageUrl: "/assets/color-clash-avatars/alex.png",
    ringColor: "#3b82f6",
    pillBg: "from-blue-500 to-blue-700",
    pillBorder: "border-sky-300",
    tagline: "Red Hoodie \u2022 Card Strategist",
    priceCoins: 0,
    isFreeStarter: true
  },
  {
    id: "mia",
    name: "Mia",
    gender: "female",
    imageUrl: "/assets/color-clash-avatars/mia.png",
    ringColor: "#ec4899",
    pillBg: "from-pink-500 to-rose-600",
    pillBorder: "border-pink-300",
    tagline: "Bright Smile \u2022 Wild Master",
    priceCoins: 0,
    isFreeStarter: true
  },
  {
    id: "noah",
    name: "Noah",
    gender: "male",
    imageUrl: "/assets/color-clash-avatars/noah.png",
    ringColor: "#10b981",
    pillBg: "from-emerald-500 to-green-700",
    pillBorder: "border-emerald-300",
    tagline: "Emerald Ace \u2022 Quick Shouter",
    priceCoins: 500
  },
  {
    id: "emma",
    name: "Emma",
    gender: "female",
    imageUrl: "/assets/color-clash-avatars/emma.png",
    ringColor: "#a855f7",
    pillBg: "from-purple-500 to-violet-700",
    pillBorder: "border-purple-300",
    tagline: "Sharp Glasses \u2022 Tactician",
    priceCoins: 500
  },
  {
    id: "leo",
    name: "Leo",
    gender: "male",
    imageUrl: "/assets/color-clash-avatars/leo.png",
    ringColor: "#f97316",
    pillBg: "from-amber-500 to-orange-600",
    pillBorder: "border-amber-300",
    tagline: "Gold Cap \u2022 Reverse Pro",
    priceCoins: 1200
  },
  {
    id: "ava",
    name: "Ava",
    gender: "female",
    imageUrl: "/assets/color-clash-avatars/ava.png",
    ringColor: "#06b6d4",
    pillBg: "from-cyan-500 to-teal-600",
    pillBorder: "border-cyan-300",
    tagline: "Cool Shades \u2022 High Roller",
    priceCoins: 1200
  },
  {
    id: "jay",
    name: "Jay",
    gender: "male",
    imageUrl: "/assets/color-clash-avatars/jay.png",
    ringColor: "#eab308",
    pillBg: "from-yellow-500 to-amber-600",
    pillBorder: "border-yellow-200",
    tagline: "Green Hoodie \u2022 Draw +4 Ace",
    priceCoins: 2400
  },
  {
    id: "zoe",
    name: "Zoe",
    gender: "female",
    imageUrl: "/assets/color-clash-avatars/zoe.png",
    ringColor: "#f43f5e",
    pillBg: "from-rose-500 to-pink-600",
    pillBorder: "border-rose-300",
    tagline: "Pink Beanie \u2022 Peace & Wilds",
    priceCoins: 2400
  },
  {
    id: "max",
    name: "Max",
    gender: "male",
    imageUrl: "/assets/color-clash-avatars/max.png",
    ringColor: "#2563eb",
    pillBg: "from-blue-600 to-indigo-700",
    pillBorder: "border-blue-300",
    tagline: "Blue Hoodie \u2022 Card Counter",
    priceCoins: 4500
  },
  {
    id: "sam",
    name: "Sam",
    gender: "male",
    imageUrl: "/assets/color-clash-avatars/sam.png",
    ringColor: "#8b5cf6",
    pillBg: "from-violet-600 to-purple-800",
    pillBorder: "border-violet-300",
    tagline: "Cool Beanie \u2022 Color Clash Legend",
    priceCoins: 8e3
  }
];
function getColorClashAvatarById(avatarId, fallbackIndex = 0) {
  if (avatarId) {
    const found = COLOR_CLASH_CHARACTER_AVATARS.find((a) => a.id === avatarId);
    if (found) return found;
  }
  return COLOR_CLASH_CHARACTER_AVATARS[fallbackIndex % COLOR_CLASH_CHARACTER_AVATARS.length];
}
var COLOR_CLASH_BOT_NAMES = [
  "Alex",
  "Mia",
  "Noah",
  "Emma",
  "Leo",
  "Ava",
  "Jay",
  "Zoe",
  "Max",
  "Sam"
];
var COLOR_CLASH_AVATAR_COLORS = [
  "#3b82f6",
  // Blue (Alex)
  "#ec4899",
  // Pink (Mia)
  "#10b981",
  // Emerald (Noah)
  "#a855f7",
  // Purple (Emma)
  "#f97316",
  // Orange (Leo)
  "#06b6d4",
  // Cyan (Ava)
  "#eab308",
  // Gold (Jay)
  "#f43f5e",
  // Rose (Zoe)
  "#2563eb",
  // Royal Blue (Max)
  "#8b5cf6"
  // Violet (Sam)
];
function shuffleCards(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function getCardLabel(color, value) {
  const colorTitle = color === "wild" ? "" : `${color.charAt(0).toUpperCase()}${color.slice(1)} `;
  switch (value) {
    case "skip":
      return `${colorTitle}Skip`;
    case "reverse":
      return `${colorTitle}Reverse`;
    case "draw2":
      return `${colorTitle}Draw Two (+2)`;
    case "wild":
      return "Wild";
    case "wild4":
      return "Wild Draw Four (+4)";
    default:
      return `${colorTitle}${value}`;
  }
}
function getCardPoints(value) {
  if (value === "wild" || value === "wild4") return 50;
  if (value === "skip" || value === "reverse" || value === "draw2") return 20;
  return parseInt(value, 10) || 0;
}
function createColorClashDeck() {
  const deck = [];
  let seq = 1;
  for (const color of COLOR_CLASH_COLORS) {
    deck.push({
      id: `cc_${seq++}_${color}_0`,
      color,
      value: "0",
      label: getCardLabel(color, "0"),
      points: 0
    });
    const numbers = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
    for (const num of numbers) {
      for (let copy = 0; copy < 2; copy++) {
        deck.push({
          id: `cc_${seq++}_${color}_${num}_${copy}`,
          color,
          value: num,
          label: getCardLabel(color, num),
          points: getCardPoints(num)
        });
      }
    }
    const actions = ["skip", "reverse", "draw2"];
    for (const action of actions) {
      for (let copy = 0; copy < 2; copy++) {
        deck.push({
          id: `cc_${seq++}_${color}_${action}_${copy}`,
          color,
          value: action,
          label: getCardLabel(color, action),
          points: 20
        });
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({
      id: `cc_${seq++}_wild_${i}`,
      color: "wild",
      value: "wild",
      label: "Wild",
      points: 50
    });
    deck.push({
      id: `cc_${seq++}_wild4_${i}`,
      color: "wild",
      value: "wild4",
      label: "Wild Draw Four (+4)",
      points: 50
    });
  }
  return shuffleCards(deck);
}
function canPlayColorClashCard(card, topCard, currentColor, playerHand) {
  if (!topCard) return true;
  if (card.value === "wild") {
    return true;
  }
  if (card.value === "wild4") {
    const hasMatchingColorInHand = playerHand.some(
      (c) => c.id !== card.id && c.color === currentColor
    );
    return !hasMatchingColorInHand;
  }
  if (card.color === currentColor) {
    return true;
  }
  if (card.value === topCard.value) {
    return true;
  }
  return false;
}
function drawCardsFromDeck(deck, discardPile, count) {
  let workingDeck = [...deck];
  let workingDiscard = [...discardPile];
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (workingDeck.length === 0) {
      if (workingDiscard.length <= 1) {
        workingDeck = createColorClashDeck();
      } else {
        const top = workingDiscard[workingDiscard.length - 1];
        const underCards = workingDiscard.slice(0, workingDiscard.length - 1);
        workingDeck = shuffleCards(underCards);
        workingDiscard = [top];
      }
    }
    const card = workingDeck.shift();
    if (card) {
      drawn.push(card);
    }
  }
  return {
    drawn,
    nextDeck: workingDeck,
    nextDiscardPile: workingDiscard
  };
}
function getNextTurnIndex(currentTurn, direction, playerCount, steps = 1) {
  if (playerCount <= 0) return 0;
  return ((currentTurn + direction * steps) % playerCount + playerCount) % playerCount;
}
function calculateWinnerPoints(players, winnerId) {
  let total = 0;
  for (const p of players) {
    if (p.id === winnerId) continue;
    for (const c of p.hand) {
      total += c.points;
    }
  }
  return total;
}
function chooseDominantColor(hand) {
  const counts = {
    red: 0,
    yellow: 0,
    green: 0,
    blue: 0
  };
  for (const c of hand) {
    if (c.color !== "wild") {
      counts[c.color]++;
    }
  }
  let bestColor = COLOR_CLASH_COLORS[Math.floor(Math.random() * COLOR_CLASH_COLORS.length)];
  let bestCount = -1;
  for (const col of COLOR_CLASH_COLORS) {
    if (counts[col] > bestCount) {
      bestCount = counts[col];
      bestColor = col;
    }
  }
  return bestColor;
}
function getCatchablePlayers(players, now = Date.now()) {
  return players.filter(
    (p) => p.hand.length === 1 && !p.calledColorClash && now >= p.colorClashGraceUntil
  );
}
function initializeColorClashMatch(baseState) {
  let fullDeck = createColorClashDeck();
  const players = baseState.players.map((p, idx) => {
    const hand = fullDeck.splice(0, 7);
    return {
      ...p,
      hand,
      calledColorClash: false,
      colorClashGraceUntil: 0,
      lastMove: void 0,
      avatarColor: p.avatarColor || COLOR_CLASH_AVATAR_COLORS[idx % COLOR_CLASH_AVATAR_COLORS.length]
    };
  });
  let firstCard = fullDeck.shift();
  while (firstCard.value === "wild4") {
    fullDeck.push(firstCard);
    fullDeck = shuffleCards(fullDeck);
    firstCard = fullDeck.shift();
  }
  const discardPile = [firstCard];
  let currentTurn = 0;
  let direction = 1;
  let currentColor = firstCard.color === "wild" ? "red" : firstCard.color;
  let awaitingInitialColorFrom = null;
  let lastActionText = `Dealt 7 cards to ${players.length} players. Top card: ${firstCard.label}!`;
  let lastEventBanner = null;
  if (firstCard.value === "wild") {
    const firstPlayer = players[0];
    if (firstPlayer.isBot) {
      currentColor = chooseDominantColor(firstPlayer.hand);
      lastActionText = `Starting card is WILD! ${firstPlayer.name} chose ${currentColor.toUpperCase()}!`;
    } else {
      awaitingInitialColorFrom = firstPlayer.id;
      lastActionText = `Starting card is WILD! ${firstPlayer.name}, choose the starting color!`;
    }
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: "STARTING WILD CARD!",
      type: "wild"
    };
  } else if (firstCard.value === "skip") {
    const skippedPlayer = players[0];
    currentTurn = getNextTurnIndex(0, direction, players.length, 1);
    lastActionText = `Starting card is SKIP! ${skippedPlayer.name} is skipped!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${skippedPlayer.name.toUpperCase()} SKIPPED!`,
      type: "skip"
    };
  } else if (firstCard.value === "reverse") {
    direction = -1;
    if (players.length === 2) {
      currentTurn = getNextTurnIndex(0, direction, players.length, 1);
      lastActionText = `Starting card is REVERSE (Acts as Skip in 2P)!`;
    } else {
      currentTurn = getNextTurnIndex(0, direction, players.length, 1);
      lastActionText = `Starting card is REVERSE! Flow reversed counter-clockwise!`;
    }
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: "DIRECTION REVERSED!",
      type: "reverse"
    };
  } else if (firstCard.value === "draw2") {
    const victim = players[0];
    const drawRes = drawCardsFromDeck(fullDeck, discardPile, 2);
    fullDeck = drawRes.nextDeck;
    victim.hand.push(...drawRes.drawn);
    currentTurn = getNextTurnIndex(0, direction, players.length, 1);
    lastActionText = `Starting card is DRAW TWO! ${victim.name} draws 2 cards and is skipped!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${victim.name.toUpperCase()} +2 CARDS!`,
      type: "draw2"
    };
  }
  return {
    ...baseState,
    gameState: "PLAYING",
    deck: fullDeck,
    discardPile,
    players,
    currentTurn,
    direction,
    currentColor,
    pendingDrawnCard: null,
    awaitingInitialColorFrom,
    lastActionText,
    lastEventBanner,
    winner: null,
    roundPointsWon: 0
  };
}
function applyColorClashPlayCard(state, playerId, cardId, chosenColor, autoCallColorClash) {
  if (state.gameState !== "PLAYING") {
    return { nextState: state, error: "Game is not currently active." };
  }
  if (state.awaitingInitialColorFrom) {
    return { nextState: state, error: "Waiting for starting Wild color selection." };
  }
  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1 || playerIndex !== state.currentTurn) {
    return { nextState: state, error: "It isn't your turn!" };
  }
  const player = state.players[playerIndex];
  if (state.pendingDrawnCard && state.pendingDrawnCard.playerId === playerId) {
    if (state.pendingDrawnCard.card.id !== cardId) {
      return {
        nextState: state,
        error: "You must either play the card you just drew or keep it."
      };
    }
  }
  const cardToPlay = player.hand.find((c) => c.id === cardId);
  if (!cardToPlay) {
    return { nextState: state, error: "Card not found in hand." };
  }
  const topCard = state.discardPile[state.discardPile.length - 1];
  if (!canPlayColorClashCard(cardToPlay, topCard, state.currentColor, player.hand)) {
    if (cardToPlay.value === "wild4") {
      return {
        nextState: state,
        error: `Wild Draw Four (+4) can only be played when you have NO ${state.currentColor.toUpperCase()} cards in hand!`
      };
    }
    return {
      nextState: state,
      error: `Card must match ${state.currentColor.toUpperCase()} or ${topCard?.value.toUpperCase()}!`
    };
  }
  let nextDeck = [...state.deck];
  let nextDiscard = [...state.discardPile, cardToPlay];
  const nextPlayers = state.players.map((p) => ({ ...p, hand: [...p.hand] }));
  const activePlayer = nextPlayers[playerIndex];
  activePlayer.hand = activePlayer.hand.filter((c) => c.id !== cardToPlay.id);
  const nextColor = cardToPlay.color === "wild" ? chosenColor || state.currentColor : cardToPlay.color;
  activePlayer.lastMove = {
    action: "played",
    text: cardToPlay.color === "wild" ? `${cardToPlay.label} (${nextColor.toUpperCase()})` : cardToPlay.label,
    cardLabel: cardToPlay.label,
    cardColor: cardToPlay.color === "wild" ? nextColor : cardToPlay.color,
    timestamp: Date.now()
  };
  if (activePlayer.hand.length === 0) {
    const pointsWon = calculateWinnerPoints(nextPlayers, activePlayer.id);
    activePlayer.score += pointsWon;
    return {
      nextState: {
        ...state,
        gameState: "GAME_OVER",
        deck: nextDeck,
        discardPile: nextDiscard,
        players: nextPlayers,
        currentColor: nextColor,
        pendingDrawnCard: null,
        winner: activePlayer,
        roundPointsWon: pointsWon,
        lastActionText: `\u{1F3C6} ${activePlayer.name} played their final card (${cardToPlay.label}) and WON (+${pointsWon} pts)!`,
        lastEventBanner: {
          id: `ev_${Date.now()}`,
          text: `${activePlayer.name.toUpperCase()} WINS!`,
          type: "win"
        }
      }
    };
  }
  if (activePlayer.hand.length === 1) {
    if (autoCallColorClash || activePlayer.calledColorClash) {
      activePlayer.calledColorClash = true;
      activePlayer.colorClashGraceUntil = 0;
    } else {
      activePlayer.calledColorClash = false;
      activePlayer.colorClashGraceUntil = Date.now() + 2e3;
    }
  } else {
    activePlayer.calledColorClash = false;
    activePlayer.colorClashGraceUntil = 0;
  }
  let nextDirection = state.direction;
  let nextTurn = state.currentTurn;
  let lastActionText = `${activePlayer.name} played ${cardToPlay.label}.`;
  let lastEventBanner = null;
  if (cardToPlay.value === "skip") {
    const skippedIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    const skippedPlayer = nextPlayers[skippedIdx];
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 2);
    lastActionText = `${activePlayer.name} played ${cardToPlay.label} \u2014 ${skippedPlayer.name}'s turn is SKIPPED!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${skippedPlayer.name.toUpperCase()} SKIPPED!`,
      type: "skip"
    };
  } else if (cardToPlay.value === "reverse") {
    nextDirection = state.direction * -1;
    if (nextPlayers.length === 2) {
      nextTurn = state.currentTurn;
      const otherIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
      lastActionText = `${activePlayer.name} played ${cardToPlay.label} \u2014 acts as SKIP in 2-Player! ${nextPlayers[otherIdx].name} skipped!`;
      lastEventBanner = {
        id: `ev_${Date.now()}`,
        text: "REVERSE (2P SKIP)!",
        type: "reverse"
      };
    } else {
      nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
      lastActionText = `${activePlayer.name} reversed direction to ${nextDirection === 1 ? "Clockwise \u21BB" : "Counter-Clockwise \u21BA"}!`;
      lastEventBanner = {
        id: `ev_${Date.now()}`,
        text: "DIRECTION REVERSED!",
        type: "reverse"
      };
    }
  } else if (cardToPlay.value === "draw2") {
    const victimIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    const victim = nextPlayers[victimIdx];
    const drawRes = drawCardsFromDeck(nextDeck, nextDiscard, 2);
    nextDeck = drawRes.nextDeck;
    nextDiscard = drawRes.nextDiscardPile;
    victim.hand.push(...drawRes.drawn);
    victim.calledColorClash = false;
    victim.colorClashGraceUntil = 0;
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 2);
    lastActionText = `${activePlayer.name} played ${cardToPlay.label} \u2014 ${victim.name} draws 2 cards and is skipped!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${victim.name.toUpperCase()} +2 CARDS!`,
      type: "draw2"
    };
  } else if (cardToPlay.value === "wild") {
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    lastActionText = `${activePlayer.name} played WILD and set the color to ${nextColor.toUpperCase()}!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `COLOR: ${nextColor.toUpperCase()}!`,
      type: "wild"
    };
  } else if (cardToPlay.value === "wild4") {
    const victimIdx = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
    const victim = nextPlayers[victimIdx];
    const drawRes = drawCardsFromDeck(nextDeck, nextDiscard, 4);
    nextDeck = drawRes.nextDeck;
    nextDiscard = drawRes.nextDiscardPile;
    victim.hand.push(...drawRes.drawn);
    victim.calledColorClash = false;
    victim.colorClashGraceUntil = 0;
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 2);
    lastActionText = `${activePlayer.name} unleashed WILD DRAW FOUR (+4)! Color is ${nextColor.toUpperCase()} & ${victim.name} draws 4 cards!`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `WILD +4! ${victim.name.toUpperCase()} DRAWS 4!`,
      type: "wild4"
    };
  } else {
    nextTurn = getNextTurnIndex(state.currentTurn, nextDirection, nextPlayers.length, 1);
  }
  if (activePlayer.hand.length === 1 && activePlayer.calledColorClash) {
    lastActionText += ` \u{1F525} ${activePlayer.name} called "Last Call!"`;
    lastEventBanner = {
      id: `ev_${Date.now()}`,
      text: `${activePlayer.name.toUpperCase()}: LAST CALL!`,
      type: "clash"
    };
  }
  return {
    nextState: {
      ...state,
      deck: nextDeck,
      discardPile: nextDiscard,
      players: nextPlayers,
      currentTurn: nextTurn,
      direction: nextDirection,
      currentColor: nextColor,
      pendingDrawnCard: null,
      lastActionText,
      lastEventBanner
    }
  };
}
function applyColorClashDrawCard(state, playerId) {
  if (state.gameState !== "PLAYING") {
    return { nextState: state, error: "Game is not active." };
  }
  if (state.awaitingInitialColorFrom) {
    return { nextState: state, error: "Choose the starting color first." };
  }
  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1 || playerIndex !== state.currentTurn) {
    return { nextState: state, error: "It isn't your turn!" };
  }
  if (state.pendingDrawnCard) {
    return {
      nextState: state,
      error: "Decide whether to Play Immediately or Keep the card you already drew."
    };
  }
  const nextPlayers = state.players.map((p) => ({ ...p, hand: [...p.hand] }));
  const activePlayer = nextPlayers[playerIndex];
  const drawRes = drawCardsFromDeck(state.deck, state.discardPile, 1);
  const drawnCard = drawRes.drawn[0];
  if (!drawnCard) {
    return { nextState: state, error: "No cards available to draw." };
  }
  activePlayer.hand.push(drawnCard);
  activePlayer.calledColorClash = false;
  activePlayer.colorClashGraceUntil = 0;
  activePlayer.lastMove = {
    action: "drew",
    text: "Drew 1 Card",
    timestamp: Date.now()
  };
  const topCard = drawRes.nextDiscardPile[drawRes.nextDiscardPile.length - 1];
  const isPlayable = canPlayColorClashCard(
    drawnCard,
    topCard,
    state.currentColor,
    activePlayer.hand
  );
  if (isPlayable && !activePlayer.isBot) {
    return {
      drawnCard,
      isPlayable: true,
      nextState: {
        ...state,
        deck: drawRes.nextDeck,
        discardPile: drawRes.nextDiscardPile,
        players: nextPlayers,
        pendingDrawnCard: {
          playerId: activePlayer.id,
          card: drawnCard
        },
        lastActionText: `${activePlayer.name} drew a playable card! Play Immediately or Keep Card?`
      }
    };
  }
  const nextTurn = getNextTurnIndex(state.currentTurn, state.direction, nextPlayers.length, 1);
  return {
    drawnCard,
    isPlayable,
    nextState: {
      ...state,
      deck: drawRes.nextDeck,
      discardPile: drawRes.nextDiscardPile,
      players: nextPlayers,
      currentTurn: nextTurn,
      pendingDrawnCard: null,
      lastActionText: `${activePlayer.name} drew 1 card and ended their turn.`
    }
  };
}
function applyColorClashKeepDrawnCard(state, playerId) {
  if (!state.pendingDrawnCard || state.pendingDrawnCard.playerId !== playerId) {
    return state;
  }
  const activePlayer = state.players[state.currentTurn];
  const nextTurn = getNextTurnIndex(state.currentTurn, state.direction, state.players.length, 1);
  return {
    ...state,
    currentTurn: nextTurn,
    pendingDrawnCard: null,
    lastActionText: `${activePlayer?.name || "Player"} kept the drawn card. Next turn!`
  };
}
function applyInitialWildColor(state, playerId, color) {
  if (state.awaitingInitialColorFrom !== playerId) return state;
  const player = state.players.find((p) => p.id === playerId);
  return {
    ...state,
    currentColor: color,
    awaitingInitialColorFrom: null,
    lastActionText: `${player?.name || "Player"} chose ${color.toUpperCase()} as the starting color!`,
    lastEventBanner: {
      id: `ev_${Date.now()}`,
      text: `STARTING COLOR: ${color.toUpperCase()}!`,
      type: "wild"
    }
  };
}
function applyCallColorClash(state, playerId) {
  const playerIdx = state.players.findIndex((p) => p.id === playerId);
  if (playerIdx === -1) return state;
  const player = state.players[playerIdx];
  if (player.hand.length > 2) return state;
  if (player.calledColorClash) return state;
  const nextPlayers = state.players.map(
    (p, idx) => idx === playerIdx ? { ...p, calledColorClash: true, colorClashGraceUntil: 0 } : p
  );
  return {
    ...state,
    players: nextPlayers,
    lastActionText: `\u{1F525} ${player.name} called "Last Call!"`,
    lastEventBanner: {
      id: `ev_${Date.now()}`,
      text: `${player.name.toUpperCase()}: LAST CALL!`,
      type: "clash"
    }
  };
}
function applyCatchColorClashFailure(state, catcherId, targetId) {
  if (state.gameState !== "PLAYING") return state;
  const now = Date.now();
  const catchable = getCatchablePlayers(state.players, now);
  const victim = targetId ? catchable.find((p) => p.id === targetId) : catchable[0];
  if (!victim) return state;
  const catcher = state.players.find((p) => p.id === catcherId);
  const drawRes = drawCardsFromDeck(state.deck, state.discardPile, 2);
  const nextPlayers = state.players.map((p) => {
    if (p.id !== victim.id) return p;
    return {
      ...p,
      hand: [...p.hand, ...drawRes.drawn],
      calledColorClash: false,
      colorClashGraceUntil: 0
    };
  });
  const catcherName = catcher ? catcher.name : "An opponent";
  return {
    ...state,
    deck: drawRes.nextDeck,
    discardPile: drawRes.nextDiscardPile,
    players: nextPlayers,
    lastActionText: `\u{1F6A8} CAUGHT! ${catcherName} caught ${victim.name} missing Last Call! ${victim.name} draws +2 penalty cards!`,
    lastEventBanner: {
      id: `ev_${Date.now()}`,
      text: `CAUGHT! ${victim.name.toUpperCase()} +2 PENALTY!`,
      type: "catch"
    }
  };
}
function computeSmartBotTurn(state) {
  if (state.gameState !== "PLAYING") return state;
  const bot = state.players[state.currentTurn];
  if (!bot || !bot.isBot) return state;
  const difficulty = state.botDifficulty || "easy";
  const catchableOpponents = getCatchablePlayers(state.players, Date.now()).filter(
    (p) => p.id !== bot.id
  );
  let workingState = state;
  if (catchableOpponents.length > 0) {
    const shouldCatch = difficulty === "hard" ? true : difficulty === "medium" ? Math.random() < 0.35 : false;
    if (shouldCatch) {
      workingState = applyCatchColorClashFailure(workingState, bot.id, catchableOpponents[0].id);
    }
  }
  const currentBot = workingState.players[workingState.currentTurn];
  const topCard = workingState.discardPile[workingState.discardPile.length - 1];
  const validCards = currentBot.hand.filter(
    (card) => canPlayColorClashCard(card, topCard, workingState.currentColor, currentBot.hand)
  );
  const easyMercyDraw = difficulty === "easy" && validCards.length > 0 && currentBot.hand.length <= 3 && Math.random() < 0.4;
  const pickCardPriority = (card) => {
    if (difficulty === "easy") {
      if (card.color !== "wild" && card.value !== "skip" && card.value !== "reverse" && card.value !== "draw2") {
        const num = parseInt(card.value, 10) || 0;
        return 1 + num;
      }
      if (card.value === "wild") return 20;
      if (card.value === "reverse") return 28;
      if (card.value === "skip") return 32;
      if (card.value === "draw2") return 36;
      return 40;
    }
    if (difficulty === "medium") {
      if (card.color !== "wild" && card.value !== "skip" && card.value !== "reverse" && card.value !== "draw2") {
        const num = parseInt(card.value, 10) || 0;
        return 15 - num;
      }
      if (card.value === "reverse") return 18;
      if (card.value === "skip") return 19;
      if (card.value === "draw2") return 20;
      if (card.value === "wild") return 30;
      return 35;
    }
    if (card.value === "draw2") return 1;
    if (card.value === "skip") return 2;
    if (card.value === "reverse") return 3;
    if (card.color !== "wild") {
      const num = parseInt(card.value, 10) || 0;
      return 20 - num;
    }
    if (card.value === "wild") return 30;
    return 35;
  };
  const selectWildColorForBot = (remainingHand) => {
    if (difficulty === "easy") {
      return COLOR_CLASH_COLORS[Math.floor(Math.random() * COLOR_CLASH_COLORS.length)];
    }
    if (difficulty === "medium" && Math.random() < 0.35) {
      return COLOR_CLASH_COLORS[Math.floor(Math.random() * COLOR_CLASH_COLORS.length)];
    }
    return chooseDominantColor(remainingHand);
  };
  const forgetColorClashChance = difficulty === "easy" ? 0.45 : difficulty === "medium" ? 0.25 : 0.1;
  if (validCards.length > 0 && !easyMercyDraw) {
    const sorted = [...validCards].sort((a, b) => pickCardPriority(a) - pickCardPriority(b));
    const chosenCard = sorted[0];
    const remainingHand = currentBot.hand.filter((c) => c.id !== chosenCard.id);
    const chosenColor = chosenCard.color === "wild" ? selectWildColorForBot(remainingHand) : void 0;
    const botRemembersColorClash = remainingHand.length === 1 ? Math.random() >= forgetColorClashChance : false;
    const res = applyColorClashPlayCard(
      workingState,
      currentBot.id,
      chosenCard.id,
      chosenColor,
      botRemembersColorClash
    );
    return res.nextState;
  }
  const drawResult = applyColorClashDrawCard(workingState, currentBot.id);
  const playDrawnProbability = difficulty === "easy" ? 0.25 : difficulty === "medium" ? 0.65 : 1;
  if (drawResult.isPlayable && drawResult.drawnCard && Math.random() < playDrawnProbability) {
    const drawn = drawResult.drawnCard;
    const updatedBot = drawResult.nextState.players[workingState.currentTurn];
    const remainingHand = updatedBot.hand.filter((c) => c.id !== drawn.id);
    const chosenColor = drawn.color === "wild" ? selectWildColorForBot(remainingHand) : void 0;
    const botRemembersColorClash = remainingHand.length === 1 ? Math.random() >= forgetColorClashChance : false;
    const stateBeforePlay = {
      ...drawResult.nextState,
      currentTurn: workingState.currentTurn
    };
    const playRes = applyColorClashPlayCard(
      stateBeforePlay,
      currentBot.id,
      drawn.id,
      chosenColor,
      botRemembersColorClash
    );
    return {
      ...playRes.nextState,
      lastActionText: `${currentBot.name} drew a card and played ${drawn.label}!`
    };
  }
  return drawResult.nextState;
}
function applyColorClashTimeoutTurn(state) {
  if (state.gameState !== "PLAYING") return state;
  if (state.awaitingInitialColorFrom) {
    const picker = state.players.find((p) => p.id === state.awaitingInitialColorFrom);
    const chosenColor = picker ? chooseDominantColor(picker.hand) : "red";
    const next = applyInitialWildColor(state, state.awaitingInitialColorFrom, chosenColor);
    return {
      ...next,
      lastActionText: `\u23F1 ${picker?.name || "Player"} ran out of time \u2014 Auto-picked ${chosenColor.toUpperCase()}!`
    };
  }
  if (state.pendingDrawnCard) {
    const p = state.players.find((pl) => pl.id === state.pendingDrawnCard?.playerId);
    const next = applyColorClashKeepDrawnCard(state, state.pendingDrawnCard.playerId);
    return {
      ...next,
      lastActionText: `\u23F1 ${p?.name || "Player"} ran out of time \u2014 Kept drawn card!`
    };
  }
  const activePlayer = state.players[state.currentTurn];
  if (!activePlayer) return state;
  const drawResult = applyColorClashDrawCard(state, activePlayer.id);
  let resolved = drawResult.nextState;
  if (resolved.pendingDrawnCard?.playerId === activePlayer.id) {
    resolved = applyColorClashKeepDrawnCard(resolved, activePlayer.id);
  }
  return {
    ...resolved,
    lastActionText: `\u23F1 ${activePlayer.name} ran out of time \u2014 Drew 1 penalty card!`
  };
}

// src/utils/donkeyLogic.ts
var SUIT_ORDER = {
  spades: 0,
  hearts: 1,
  diamonds: 2,
  clubs: 3
};
var SUIT_SYMBOLS = {
  spades: "\u2660",
  hearts: "\u2665",
  diamonds: "\u2666",
  clubs: "\u2663"
};
var SUIT_NAMES = {
  spades: "Spades",
  hearts: "Hearts",
  diamonds: "Diamonds",
  clubs: "Clubs"
};
var RANK_LABELS = {
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K",
  14: "A"
};
var RANK_NAMES = {
  2: "Two",
  3: "Three",
  4: "Four",
  5: "Five",
  6: "Six",
  7: "Seven",
  8: "Eight",
  9: "Nine",
  10: "Ten",
  11: "Jack",
  12: "Queen",
  13: "King",
  14: "Ace"
};
var DONKEY_BOT_NAMES = [
  "Ryan",
  "Evelyn",
  "Caleb",
  "Hazel",
  "Dylan",
  "Lila",
  "Owen",
  "Scarlett",
  "Aiden",
  "Chloe"
];
var DONKEY_AVATARS = [
  {
    id: "ryan",
    name: "Ryan",
    gender: "male",
    img: "/assets/donkey-avatars/ryan.png",
    ring: "#3b82f6",
    tagline: "Card Strategist",
    priceCoins: 0,
    isFreeStarter: true
  },
  {
    id: "evelyn",
    name: "Evelyn",
    gender: "female",
    img: "/assets/donkey-avatars/evelyn.png",
    ring: "#ec4899",
    tagline: "Trick Master",
    priceCoins: 0,
    isFreeStarter: true
  },
  {
    id: "caleb",
    name: "Caleb",
    gender: "male",
    img: "/assets/donkey-avatars/caleb.png",
    ring: "#10b981",
    tagline: "Sharp Ace",
    priceCoins: 500
  },
  {
    id: "hazel",
    name: "Hazel",
    gender: "female",
    img: "/assets/donkey-avatars/hazel.png",
    ring: "#a855f7",
    tagline: "Suit Tactician",
    priceCoins: 500
  },
  {
    id: "dylan",
    name: "Dylan",
    gender: "male",
    img: "/assets/donkey-avatars/dylan.png",
    ring: "#f97316",
    tagline: "Bold Leader",
    priceCoins: 1200
  },
  {
    id: "lila",
    name: "Lila",
    gender: "female",
    img: "/assets/donkey-avatars/lila.png",
    ring: "#eab308",
    tagline: "Cutting Card Pro",
    priceCoins: 1200
  },
  {
    id: "owen",
    name: "Owen",
    gender: "male",
    img: "/assets/donkey-avatars/owen.png",
    ring: "#06b6d4",
    tagline: "Card Counter",
    priceCoins: 2400
  },
  {
    id: "scarlett",
    name: "Scarlett",
    gender: "female",
    img: "/assets/donkey-avatars/scarlett.png",
    ring: "#f43f5e",
    tagline: "Royal Queen",
    priceCoins: 2400
  },
  {
    id: "aiden",
    name: "Aiden",
    gender: "male",
    img: "/assets/donkey-avatars/aiden.png",
    ring: "#6366f1",
    tagline: "Ace Hunter",
    priceCoins: 4500
  },
  {
    id: "chloe",
    name: "Chloe",
    gender: "female",
    img: "/assets/donkey-avatars/chloe.png",
    ring: "#14b8a6",
    tagline: "Grand Champion",
    priceCoins: 8e3
  }
];
function createDonkeyDeck() {
  const suits = ["spades", "hearts", "diamonds", "clubs"];
  const ranks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const deck = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      const symbol = SUIT_SYMBOLS[suit];
      const rLabel = RANK_LABELS[rank];
      deck.push({
        id: `${suit}_${rank}`,
        suit,
        rank,
        label: `${rLabel}${symbol}`,
        title: `${RANK_NAMES[rank]} of ${SUIT_NAMES[suit]}`
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
function sortDonkeyHand(hand) {
  return [...hand].sort((a, b) => {
    const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    if (suitDiff !== 0) return suitDiff;
    return a.rank - b.rank;
  });
}
function getNextActivePlayerIndex2(players, fromIndex) {
  const total = players.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    if (!players[idx].isSafe && players[idx].hand.length > 0) {
      return idx;
    }
  }
  return fromIndex;
}
function getLegalCardIdsForPlayer(state, player) {
  const legal = /* @__PURE__ */ new Set();
  if (state.gameState !== "PLAYING" || player.isSafe || player.hand.length === 0) {
    return legal;
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== player.id) {
    return legal;
  }
  if (state.isFirstTurnOfRound) {
    const aceOfSpades = player.hand.find((c) => c.suit === "spades" && c.rank === 14);
    if (aceOfSpades) {
      legal.add(aceOfSpades.id);
      return legal;
    }
  }
  if (!state.ledSuit || state.currentTrick.length === 0) {
    player.hand.forEach((c) => legal.add(c.id));
    return legal;
  }
  const sameSuitCards = player.hand.filter((c) => c.suit === state.ledSuit);
  if (sameSuitCards.length > 0) {
    sameSuitCards.forEach((c) => legal.add(c.id));
    return legal;
  }
  player.hand.forEach((c) => legal.add(c.id));
  return legal;
}
function initializeDonkeyMatch(existingState) {
  const state = JSON.parse(JSON.stringify(existingState));
  const targetCount = Math.min(6, Math.max(3, state.maxPlayers || 4));
  const usedNames = new Set(state.players.map((p) => p.name));
  const usedAvatars = new Set(state.players.map((p) => p.avatarId));
  while (state.players.length < targetCount) {
    const avatar = DONKEY_AVATARS.find((a) => !usedAvatars.has(a.id) && !usedNames.has(a.name)) || DONKEY_AVATARS[state.players.length % DONKEY_AVATARS.length];
    usedAvatars.add(avatar.id);
    const candidateName = !usedNames.has(avatar.name) ? avatar.name : DONKEY_BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot ${state.players.length + 1}`;
    usedNames.add(candidateName);
    state.players.push({
      id: `donkey_bot_${Date.now()}_${state.players.length}`,
      name: candidateName,
      avatarId: avatar.id,
      isBot: true,
      botDifficulty: state.botDifficulty || "medium",
      hand: [],
      handCount: 0,
      isSafe: false,
      safeRank: null,
      isDonkey: false,
      isReady: true,
      connected: true
    });
  }
  state.players.forEach((p) => {
    if (p.isBot) {
      p.botDifficulty = state.botDifficulty || "medium";
    }
    p.hand = [];
    p.handCount = 0;
    p.isSafe = false;
    p.safeRank = null;
    p.isDonkey = false;
    p.lastActionText = void 0;
  });
  const deck = createDonkeyDeck();
  const numPlayers = state.players.length;
  deck.forEach((card, i) => {
    state.players[i % numPlayers].hand.push(card);
  });
  let aceHolderIndex = 0;
  state.players.forEach((p, idx) => {
    p.hand = sortDonkeyHand(p.hand);
    p.handCount = p.hand.length;
    if (p.hand.some((c) => c.suit === "spades" && c.rank === 14)) {
      aceHolderIndex = idx;
    }
  });
  const aceHolder = state.players[aceHolderIndex];
  const activeIds = state.players.map((p) => p.id);
  state.gameState = "PLAYING";
  state.currentTurnIndex = aceHolderIndex;
  state.trickLeaderIndex = aceHolderIndex;
  state.ledSuit = null;
  state.currentTrick = [];
  state.ActiveTrickParticipants = activeIds;
  state.discardedCards = [];
  state.knownVoidSuits = {};
  state.isFirstTurnOfRound = true;
  state.safeOrder = [];
  state.donkeyPlayerId = null;
  state.lastCompletedTrick = null;
  state.roundNumber = (state.roundNumber || 0) + 1;
  state.lastEventBanner = `${aceHolder.name} holds the Ace of Spades (A\u2660) and leads the first trick!`;
  return state;
}
function checkAndFinalizeDonkeyGameOver(state) {
  for (const p of state.players) {
    if (!p.isSafe && p.hand.length === 0) {
      p.isSafe = true;
      state.safeOrder.push(p.id);
      p.safeRank = state.safeOrder.length;
      p.lastActionText = `SAFE (#${p.safeRank})`;
    }
  }
  const remainingPlayers = state.players.filter((p) => !p.isSafe && p.hand.length > 0);
  if (remainingPlayers.length <= 1) {
    state.gameState = "GAME_OVER";
    state.currentTrick = [];
    state.ledSuit = null;
    if (remainingPlayers.length === 1) {
      const loser = remainingPlayers[0];
      loser.isDonkey = true;
      loser.lastActionText = "DONKEY \u{1FACF}";
      state.donkeyPlayerId = loser.id;
      state.lastEventBanner = `\u{1FACF} GAME OVER! All others escaped Safe \u2014 ${loser.name} is crowned THE DONKEY!`;
    } else {
      const lastPlayerId = state.safeOrder[state.safeOrder.length - 1];
      const loser = state.players.find((p) => p.id === lastPlayerId) || state.players[0];
      loser.isDonkey = true;
      loser.isSafe = false;
      loser.safeRank = null;
      state.donkeyPlayerId = loser.id;
      state.lastEventBanner = `\u{1FACF} GAME OVER! ${loser.name} was the last player out and is crowned THE DONKEY!`;
    }
    return true;
  }
  return false;
}
function findHighestLedSuitPlay(trick, ledSuit) {
  const ledPlays = trick.filter((t) => t.card.suit === ledSuit);
  let highest = ledPlays[0] || trick[0];
  for (const play of ledPlays) {
    if (play.card.rank > highest.card.rank) {
      highest = play;
    }
  }
  return highest;
}
function applyDonkeyPlayCard(existingState, playerId, cardId) {
  const state = JSON.parse(JSON.stringify(existingState));
  if (state.gameState !== "PLAYING") {
    return { nextState: state, error: "Game is not currently active." };
  }
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) {
    return { nextState: state, error: "It is not your turn." };
  }
  const cardIndex = activePlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) {
    return { nextState: state, error: "Card not found in hand." };
  }
  const card = activePlayer.hand[cardIndex];
  const legalIds = getLegalCardIdsForPlayer(state, activePlayer);
  if (!legalIds.has(card.id)) {
    if (state.isFirstTurnOfRound) {
      return {
        nextState: state,
        error: "The round must begin with the Ace of Spades (A\u2660)!"
      };
    }
    return {
      nextState: state,
      error: `You must follow the led suit (${SUIT_NAMES[state.ledSuit]})!`
    };
  }
  const isLeadingTrick = state.currentTrick.length === 0 || !state.ledSuit;
  if (isLeadingTrick) {
    state.ledSuit = card.suit;
    state.trickLeaderIndex = state.currentTurnIndex;
    state.ActiveTrickParticipants = state.players.filter((p) => !p.isSafe && p.hand.length > 0).map((p) => p.id);
  }
  const ledSuit = state.ledSuit;
  const isCuttingCard = !isLeadingTrick && card.suit !== ledSuit;
  activePlayer.hand.splice(cardIndex, 1);
  activePlayer.hand = sortDonkeyHand(activePlayer.hand);
  activePlayer.handCount = activePlayer.hand.length;
  state.isFirstTurnOfRound = false;
  const trickPlay = {
    playerId: activePlayer.id,
    playerName: activePlayer.name,
    card,
    isThulla: isCuttingCard
  };
  state.currentTrick.push(trickPlay);
  activePlayer.lastActionText = isCuttingCard ? `Cut ${card.label}!` : `\u{1F0CF} ${card.label}`;
  if (isCuttingCard) {
    if (!state.knownVoidSuits[activePlayer.id]) {
      state.knownVoidSuits[activePlayer.id] = [];
    }
    if (!state.knownVoidSuits[activePlayer.id].includes(ledSuit)) {
      state.knownVoidSuits[activePlayer.id].push(ledSuit);
    }
    const highestPlay = findHighestLedSuitPlay(state.currentTrick, ledSuit);
    const penalisedIndex = state.players.findIndex((p) => p.id === highestPlay.playerId);
    const penalisedPlayer = state.players[penalisedIndex] || state.players[state.trickLeaderIndex];
    if (activePlayer.hand.length === 0 && !activePlayer.isSafe) {
      activePlayer.isSafe = true;
      state.safeOrder.push(activePlayer.id);
      activePlayer.safeRank = state.safeOrder.length;
      activePlayer.lastActionText = `SAFE (#${activePlayer.safeRank})`;
    }
    const tableCards = state.currentTrick.map((t) => t.card);
    penalisedPlayer.isSafe = false;
    penalisedPlayer.safeRank = null;
    state.safeOrder = state.safeOrder.filter((id) => id !== penalisedPlayer.id);
    penalisedPlayer.hand = sortDonkeyHand([...penalisedPlayer.hand, ...tableCards]);
    penalisedPlayer.handCount = penalisedPlayer.hand.length;
    penalisedPlayer.lastActionText = `Picked up ${tableCards.length} cards!`;
    const summaryText = `\u26A1 CUTTING CARD! ${activePlayer.name} put ${card.label} (${card.title}) on ${penalisedPlayer.name} (${highestPlay.card.label}) \u2014 ${penalisedPlayer.name} picks up all ${tableCards.length} cards!`;
    state.lastCompletedTrick = {
      id: `trick_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ledSuit,
      plays: [...state.currentTrick],
      outcome: "THULLA_PICKUP",
      targetPlayerId: penalisedPlayer.id,
      targetPlayerName: penalisedPlayer.name,
      thullaByPlayerId: activePlayer.id,
      thullaByPlayerName: activePlayer.name,
      cuttingCard: card,
      highestLedCard: highestPlay.card,
      pickedUpCount: tableCards.length,
      summaryText,
      timestamp: Date.now()
    };
    state.lastEventBanner = summaryText;
    state.currentTrick = [];
    state.ledSuit = null;
    if (checkAndFinalizeDonkeyGameOver(state)) {
      return { nextState: state };
    }
    state.currentTurnIndex = penalisedIndex >= 0 ? penalisedIndex : 0;
    state.trickLeaderIndex = state.currentTurnIndex;
    state.ActiveTrickParticipants = state.players.filter((p) => !p.isSafe && p.hand.length > 0).map((p) => p.id);
    return { nextState: state };
  }
  const expectedPlaysCount = state.ActiveTrickParticipants.length;
  if (state.currentTrick.length >= expectedPlaysCount) {
    const highestPlay = findHighestLedSuitPlay(state.currentTrick, ledSuit);
    const winnerIndex = state.players.findIndex((p) => p.id === highestPlay.playerId);
    const trickWinner = state.players[winnerIndex] || activePlayer;
    const trickCards = state.currentTrick.map((t) => t.card);
    state.discardedCards.push(...trickCards);
    for (const p of state.players) {
      if (!p.isSafe && p.hand.length === 0) {
        p.isSafe = true;
        state.safeOrder.push(p.id);
        p.safeRank = state.safeOrder.length;
        p.lastActionText = `SAFE (#${p.safeRank})`;
      }
    }
    const summaryText = `\u2728 Clean Trick! ${trickWinner.name} won with ${highestPlay.card.label} \u2014 ${trickCards.length} cards discarded!`;
    state.lastCompletedTrick = {
      id: `trick_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ledSuit,
      plays: [...state.currentTrick],
      outcome: "CLEAN_DISCARD",
      targetPlayerId: trickWinner.id,
      targetPlayerName: trickWinner.name,
      highestLedCard: highestPlay.card,
      pickedUpCount: trickCards.length,
      summaryText,
      timestamp: Date.now()
    };
    state.lastEventBanner = summaryText;
    state.currentTrick = [];
    state.ledSuit = null;
    if (checkAndFinalizeDonkeyGameOver(state)) {
      return { nextState: state };
    }
    if (!trickWinner.isSafe && trickWinner.hand.length > 0 && winnerIndex >= 0) {
      state.currentTurnIndex = winnerIndex;
    } else {
      state.currentTurnIndex = getNextActivePlayerIndex2(
        state.players,
        winnerIndex >= 0 ? winnerIndex : state.currentTurnIndex
      );
    }
    state.trickLeaderIndex = state.currentTurnIndex;
    state.ActiveTrickParticipants = state.players.filter((p) => !p.isSafe && p.hand.length > 0).map((p) => p.id);
    return { nextState: state };
  }
  const currentHighestPlay = findHighestLedSuitPlay(state.currentTrick, ledSuit);
  if (activePlayer.hand.length === 0 && !activePlayer.isSafe && currentHighestPlay.playerId !== activePlayer.id) {
    activePlayer.isSafe = true;
    state.safeOrder.push(activePlayer.id);
    activePlayer.safeRank = state.safeOrder.length;
    activePlayer.lastActionText = `SAFE (#${activePlayer.safeRank})`;
    if (checkAndFinalizeDonkeyGameOver(state)) {
      return { nextState: state };
    }
  }
  const playedIds = new Set(state.currentTrick.map((t) => t.playerId));
  const total = state.players.length;
  let nextIdx = state.currentTurnIndex;
  for (let offset = 1; offset <= total; offset++) {
    const candidateIdx = (state.currentTurnIndex + offset) % total;
    const candidate = state.players[candidateIdx];
    if (state.ActiveTrickParticipants.includes(candidate.id) && !playedIds.has(candidate.id) && !candidate.isSafe && candidate.hand.length > 0) {
      nextIdx = candidateIdx;
      break;
    }
  }
  const nextPlayer = state.players[nextIdx];
  state.currentTurnIndex = nextIdx;
  state.lastEventBanner = `${activePlayer.name} played ${card.label}. Waiting for ${nextPlayer.name} to follow ${SUIT_NAMES[ledSuit]} (${SUIT_SYMBOLS[ledSuit]})...`;
  return { nextState: state };
}
function chooseDonkeyBotCard(state, bot) {
  const legalIds = getLegalCardIdsForPlayer(state, bot);
  const legalCards = bot.hand.filter((c) => legalIds.has(c.id));
  if (legalCards.length === 0) {
    return bot.hand[0];
  }
  if (legalCards.length === 1) {
    return legalCards[0];
  }
  const difficulty = bot.botDifficulty || state.botDifficulty || "medium";
  if (difficulty === "easy") {
    const randIndex = Math.floor(Math.random() * legalCards.length);
    return legalCards[randIndex];
  }
  const isLeading = !state.ledSuit || state.currentTrick.length === 0;
  const ledSuit = state.ledSuit;
  const isCuttingMove = !isLeading && ledSuit !== null && legalCards[0].suit !== ledSuit;
  const mySuitCounts = {
    spades: 0,
    hearts: 0,
    diamonds: 0,
    clubs: 0
  };
  bot.hand.forEach((c) => {
    mySuitCounts[c.suit]++;
  });
  const activeOpponents = state.players.filter(
    (p) => p.id !== bot.id && !p.isSafe && p.handCount > 0
  );
  if (difficulty === "medium") {
    if (isCuttingMove) {
      const sortedCut = [...legalCards].sort((a, b) => {
        const aSingletonBonus = mySuitCounts[a.suit] === 1 && a.rank >= 10 ? 2 : 0;
        const bSingletonBonus = mySuitCounts[b.suit] === 1 && b.rank >= 10 ? 2 : 0;
        if (b.rank + bSingletonBonus !== a.rank + aSingletonBonus) {
          return b.rank + bSingletonBonus - (a.rank + aSingletonBonus);
        }
        return mySuitCounts[b.suit] - mySuitCounts[a.suit];
      });
      return sortedCut[0];
    }
    if (isLeading) {
      let bestLead = legalCards[0];
      let bestLeadScore = -Infinity;
      for (const card of legalCards) {
        let score = 0;
        const discardedInSuit = state.discardedCards.filter((c) => c.suit === card.suit).length;
        const opponentVoidInSuit = activeOpponents.some(
          (opp) => (state.knownVoidSuits[opp.id] || []).includes(card.suit)
        );
        if (opponentVoidInSuit) {
          if (card.rank <= 7) {
            score += 35 + (8 - card.rank) * 3;
          } else {
            score -= 60 + card.rank * 3;
          }
        } else if (discardedInSuit <= 4 && activeOpponents.length >= 2) {
          if (card.rank >= 9 && card.rank <= 13) {
            score += 28 + card.rank * 2;
          } else if (card.rank === 14) {
            score += 22;
          } else {
            score += (14 - card.rank) * 2;
          }
        } else {
          score += (15 - card.rank) * 3.5;
        }
        score += mySuitCounts[card.suit] * 2.5;
        if (mySuitCounts[card.suit] === 1 && card.rank <= 8) {
          score += 12;
        }
        if (score > bestLeadScore) {
          bestLeadScore = score;
          bestLead = card;
        }
      }
      return bestLead;
    }
    const currentHighest2 = findHighestLedSuitPlay(state.currentTrick, ledSuit);
    const isLastInTrick2 = state.currentTrick.length + 1 >= state.ActiveTrickParticipants.length;
    const duckingCards2 = legalCards.filter((c) => c.rank < currentHighest2.card.rank).sort((a, b) => b.rank - a.rank);
    const overtakingCards2 = legalCards.filter((c) => c.rank > currentHighest2.card.rank).sort((a, b) => a.rank - b.rank);
    if (isLastInTrick2) {
      if (duckingCards2.length > 0 && duckingCards2[0].rank >= 9) {
        return duckingCards2[0];
      }
      const hasLowNextLead = bot.hand.some((c) => c.rank <= 7);
      if (hasLowNextLead && overtakingCards2.length > 0) {
        const highestOvertake = overtakingCards2[overtakingCards2.length - 1];
        if (highestOvertake.rank >= 10) {
          return highestOvertake;
        }
      }
      if (duckingCards2.length > 0) {
        return duckingCards2[0];
      }
      return overtakingCards2[overtakingCards2.length - 1] || legalCards[0];
    }
    if (duckingCards2.length > 0) {
      return duckingCards2[0];
    }
    const opponentVoidInLed = activeOpponents.some(
      (opp) => (state.knownVoidSuits[opp.id] || []).includes(ledSuit)
    );
    const discardedInLed = state.discardedCards.filter((c) => c.suit === ledSuit).length;
    if (!opponentVoidInLed && discardedInLed <= 3) {
      return overtakingCards2[overtakingCards2.length - 1];
    }
    return overtakingCards2[0] || legalCards[0];
  }
  const seenCardIds = /* @__PURE__ */ new Set();
  state.discardedCards.forEach((c) => seenCardIds.add(c.id));
  state.currentTrick.forEach((t) => seenCardIds.add(t.card.id));
  bot.hand.forEach((c) => seenCardIds.add(c.id));
  const countUnseenInSuit = (suit, minRank = 2, maxRank = 14) => {
    let count = 0;
    for (let r = minRank; r <= maxRank; r = r + 1) {
      if (!seenCardIds.has(`${suit}_${r}`)) {
        count++;
      }
    }
    return count;
  };
  const threatOpponents = [...activeOpponents].sort((a, b) => {
    if (a.handCount !== b.handCount) return a.handCount - b.handCount;
    if (!a.isBot && b.isBot) return -1;
    if (a.isBot && !b.isBot) return 1;
    return 0;
  });
  const primaryTarget = threatOpponents[0];
  if (isCuttingMove) {
    const currentHighest2 = findHighestLedSuitPlay(state.currentTrick, ledSuit);
    const victimId = currentHighest2.playerId;
    const scoredCuts = legalCards.map((card) => {
      let score = card.rank * 7;
      if (mySuitCounts[card.suit] === 1 && card.rank >= 9) {
        score += 36;
      }
      const holdsLowTrapInSameSuit = bot.hand.some(
        (c) => c.id !== card.id && c.suit === card.suit && c.rank <= 7
      );
      if (holdsLowTrapInSameSuit && card.rank >= 11) {
        score += 28;
      }
      const othersVoid = activeOpponents.some(
        (opp) => opp.id !== victimId && (state.knownVoidSuits[opp.id] || []).includes(card.suit)
      );
      if (othersVoid && card.rank >= 10) {
        score += 22;
      }
      if (card.rank <= 6) {
        score -= 45;
      }
      score += mySuitCounts[card.suit] * 3;
      return { card, score };
    });
    scoredCuts.sort((a, b) => b.score - a.score);
    return scoredCuts[0].card;
  }
  if (isLeading) {
    let bestCard = legalCards[0];
    let bestScore = -Infinity;
    for (const candidate of legalCards) {
      let score = 0;
      const suit = candidate.suit;
      const unseenTotal = countUnseenInSuit(suit, 2, 14);
      const unseenHigher = countUnseenInSuit(suit, candidate.rank + 1, 14);
      const unseenLower = countUnseenInSuit(suit, 2, candidate.rank - 1);
      const voidOpponents = activeOpponents.filter(
        (opp) => (state.knownVoidSuits[opp.id] || []).includes(suit)
      );
      const nonVoidOpponents = activeOpponents.filter(
        (opp) => !(state.knownVoidSuits[opp.id] || []).includes(suit)
      );
      const anyOpponentVoid = voidOpponents.length > 0;
      if (unseenTotal === 0) {
        score -= 220 + candidate.rank * 5;
      } else if (anyOpponentVoid) {
        if (unseenHigher === 0) {
          score -= 180 + candidate.rank * 4;
        } else {
          score += 55 + unseenHigher * 10 - candidate.rank * 3;
          if (primaryTarget && nonVoidOpponents.some((o) => o.id === primaryTarget.id)) {
            score += 30;
          }
        }
      } else {
        if (unseenTotal >= activeOpponents.length + 3) {
          if (candidate.rank >= 10) {
            score += 48 + candidate.rank * 3;
          } else {
            score += 20 + candidate.rank;
          }
        } else if (unseenHigher > 0 && candidate.rank <= 7) {
          score += 46 + (8 - candidate.rank) * 4;
        } else if (unseenHigher === 0 && unseenTotal <= activeOpponents.length) {
          score -= 75 + candidate.rank * 3;
        } else {
          score += (15 - candidate.rank) * 4 - unseenLower * 2;
        }
      }
      if (mySuitCounts[suit] === 1 && candidate.rank <= 8 && unseenHigher >= 1) {
        score += 26;
      }
      score += mySuitCounts[suit] * 3;
      if (score > bestScore) {
        bestScore = score;
        bestCard = candidate;
      }
    }
    return bestCard;
  }
  const currentHighest = findHighestLedSuitPlay(state.currentTrick, ledSuit);
  const isLastInTrick = state.currentTrick.length + 1 >= state.ActiveTrickParticipants.length;
  const playedIds = new Set(state.currentTrick.map((t) => t.playerId));
  playedIds.add(bot.id);
  const yetToPlayOpponents = state.players.filter(
    (p) => state.ActiveTrickParticipants.includes(p.id) && !playedIds.has(p.id) && !p.isSafe && p.handCount > 0
  );
  const duckingCards = legalCards.filter((c) => c.rank < currentHighest.card.rank).sort((a, b) => b.rank - a.rank);
  const overtakingCards = legalCards.filter((c) => c.rank > currentHighest.card.rank).sort((a, b) => a.rank - b.rank);
  if (isLastInTrick) {
    const highestOvertake = overtakingCards.length > 0 ? overtakingCards[overtakingCards.length - 1] : null;
    const highestDuck = duckingCards.length > 0 ? duckingCards[0] : null;
    if (highestOvertake) {
      const hasGoodNextLead = bot.hand.some(
        (c) => c.id !== highestOvertake.id && (c.rank <= 7 || countUnseenInSuit(c.suit, 2, 14) >= activeOpponents.length + 3)
      );
      if (hasGoodNextLead && highestOvertake.rank >= 11 && (!highestDuck || highestOvertake.rank - highestDuck.rank >= 2)) {
        return highestOvertake;
      }
    }
    if (highestDuck) {
      return highestDuck;
    }
    return highestOvertake || legalCards[0];
  }
  if (duckingCards.length > 0) {
    return duckingCards[0];
  }
  const someoneAfterKnownVoid = yetToPlayOpponents.some(
    (opp) => (state.knownVoidSuits[opp.id] || []).includes(ledSuit)
  );
  const unseenInLed = countUnseenInSuit(ledSuit, 2, 14);
  const highCutRisk = someoneAfterKnownVoid || unseenInLed < yetToPlayOpponents.length + 1 || yetToPlayOpponents.some((opp) => opp.handCount <= 2);
  if (!highCutRisk && unseenInLed >= yetToPlayOpponents.length + 3) {
    return overtakingCards[overtakingCards.length - 1];
  }
  return overtakingCards[0] || legalCards[0];
}

// server.ts
var getFilename = () => {
  try {
    return fileURLToPath(import.meta.url);
  } catch (_) {
    return "";
  }
};
var currentFilename = getFilename();
var currentDir = currentFilename ? path.dirname(currentFilename) : process.cwd();
var projectRoot = currentDir.endsWith("dist") ? path.resolve(currentDir, "..") : currentDir;
var rooms = /* @__PURE__ */ new Map();
var socketRoomMap = /* @__PURE__ */ new Map();
var stayAliveRooms = /* @__PURE__ */ new Map();
var stayAliveBotTimers = /* @__PURE__ */ new Map();
var stayAliveTurnTimers = /* @__PURE__ */ new Map();
var socketStayAliveMap = /* @__PURE__ */ new Map();
var fiveInARowBotTimers = /* @__PURE__ */ new Map();
var fiveInARowTurnTimers = /* @__PURE__ */ new Map();
var colorClashRooms = /* @__PURE__ */ new Map();
var colorClashBotTimers = /* @__PURE__ */ new Map();
var colorClashTurnTimers = /* @__PURE__ */ new Map();
var socketColorClashMap = /* @__PURE__ */ new Map();
var donkeyRooms = /* @__PURE__ */ new Map();
var donkeyBotTimers = /* @__PURE__ */ new Map();
var donkeyTurnTimers = /* @__PURE__ */ new Map();
var socketDonkeyMap = /* @__PURE__ */ new Map();
function normalizeTurnLimit(value, fallback = 30) {
  const n = Number(value);
  if (n === 0) return 0;
  if (n === 30) return 30;
  if (n === 60) return 60;
  return fallback;
}
var wifiRoomMeta = /* @__PURE__ */ new Map();
function getLocalLanIps() {
  const ips = [];
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      const ifaceList = nets[name] || [];
      for (const net of ifaceList) {
        if (net.family === "IPv4" && !net.internal && net.address && !net.address.startsWith("169.254.")) {
          ips.push(net.address);
        }
      }
    }
  } catch (_) {
  }
  return ips;
}
function getNetworkIdFromIp(rawIp) {
  const cleaned = (rawIp || "local").split(",")[0].trim().replace(/^::ffff:/, "");
  let key = cleaned;
  if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(cleaned)) {
    const parts = cleaned.split(".");
    if (parts.length === 4) {
      key = `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
  } else if (cleaned === "127.0.0.1" || cleaned === "::1") {
    key = "LOCAL-LAN";
  }
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 65535).toString(16).toUpperCase().padStart(4, "0");
}
function getSocketNetworkId(socket) {
  const xff = socket.handshake.headers["x-forwarded-for"];
  const rawIp = (Array.isArray(xff) ? xff[0] : xff) || socket.handshake.address || "local";
  return getNetworkIdFromIp(rawIp);
}
function getAllWifiRooms(viewerNetworkId) {
  const list = [];
  for (const room of colorClashRooms.values()) {
    if (room.gameState === "LOBBY" && room.players.length < 10) {
      const meta = wifiRoomMeta.get(`COLOR_CLASH_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      if (room.isPublic || meta?.isLocalWifi || sameWifi) {
        const host = room.players.find((p) => p.id === room.hostId) || room.players[0];
        list.push({
          game: "COLOR_CLASH",
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : "Host",
          playerCount: room.players.length,
          maxPlayers: 10,
          botCount: room.botCount,
          modeLabel: `${room.botCount} AI Bots \xB7 ${(room.botDifficulty || "easy").toUpperCase()}`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          sameWifiNetwork: sameWifi,
          isLocalWifi: Boolean(meta?.isLocalWifi)
        });
      }
    }
  }
  for (const room of stayAliveRooms.values()) {
    const maxP = room.variant === "team" ? 4 : 6;
    if (room.status === "WAITING" && room.players.length < maxP) {
      const meta = wifiRoomMeta.get(`STAY_ALIVE_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      const host = room.players.find((p) => p.id === room.hostId) || room.players[0];
      list.push({
        game: "STAY_ALIVE",
        roomId: room.roomId,
        roomName: `${host ? host.name : "Host"}'s Stay Alive Table`,
        hostName: host ? host.name : "Host",
        playerCount: room.players.length,
        maxPlayers: maxP,
        modeLabel: room.variant === "team" ? "2vs2 Team Mode" : "Standard FFA",
        turnTimeLimit: room.turnTimeLimit || 0,
        networkId: netId,
        sameWifiNetwork: sameWifi,
        isLocalWifi: Boolean(meta?.isLocalWifi)
      });
    }
  }
  for (const room of rooms.values()) {
    if (room.status === "WAITING" && room.players.length < room.maxPlayers) {
      const meta = wifiRoomMeta.get(`FIVE_IN_A_ROW_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      if (room.isPublic || meta?.isLocalWifi || sameWifi) {
        const host = room.players.find((p) => p.id === room.hostId) || room.players[0];
        list.push({
          game: "FIVE_IN_A_ROW",
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : "Host",
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          modeLabel: room.isTeamMode ? "2vs2 Teams" : `${room.maxPlayers}P Clash`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          sameWifiNetwork: sameWifi,
          isLocalWifi: Boolean(meta?.isLocalWifi)
        });
      }
    }
  }
  for (const room of donkeyRooms.values()) {
    if (room.gameState === "LOBBY" && room.players.length < room.maxPlayers) {
      const meta = wifiRoomMeta.get(`DONKEY_${room.roomId}`);
      const netId = meta?.networkId || viewerNetworkId;
      const sameWifi = netId === viewerNetworkId;
      if (room.isPublic || meta?.isLocalWifi || sameWifi) {
        const host = room.players.find((p) => p.id === room.hostId) || room.players[0];
        list.push({
          game: "DONKEY",
          roomId: room.roomId,
          roomName: room.roomName,
          hostName: host ? host.name : "Host",
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          modeLabel: `${room.maxPlayers}P \xB7 ${room.botDifficulty.toUpperCase()} AI`,
          turnTimeLimit: room.turnTimeLimit || 0,
          networkId: netId,
          sameWifiNetwork: sameWifi,
          isLocalWifi: Boolean(meta?.isLocalWifi)
        });
      }
    }
  }
  return list;
}
function broadcastWifiRooms(io) {
  const lanIps = getLocalLanIps();
  for (const clientSocket of io.sockets.sockets.values()) {
    const netId = getSocketNetworkId(clientSocket);
    clientSocket.emit("wifi:rooms_update", {
      networkId: netId,
      lanIps,
      rooms: getAllWifiRooms(netId)
    });
  }
}
var HERO_TITLES = [
  "Blue Team \xB7 Seat 1",
  "Red Team \xB7 Seat 2",
  "Blue Team Partner \xB7 Seat 3",
  "Red Team \xB7 Seat 4"
];
function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return rooms.has(code) ? generateRoomCode() : code;
}
function generateFourCharCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return stayAliveRooms.has(code) ? generateFourCharCode() : code;
}
function getClientStayAliveState(room) {
  const { deck, discardPile, ...clientState } = room;
  return {
    ...clientState,
    deckCount: deck.length,
    turnRemainingMs: room.turnDeadline && room.status === "PLAYING" ? Math.max(0, room.turnDeadline - Date.now()) : null
  };
}
function generateColorClashRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return colorClashRooms.has(code) ? generateColorClashRoomCode() : code;
}
function getClientColorClashState(room) {
  const { deck, ...clientState } = room;
  return {
    ...clientState,
    deckCount: deck.length,
    turnRemainingMs: room.turnDeadline && room.gameState === "PLAYING" ? Math.max(0, room.turnDeadline - Date.now()) : null
  };
}
function getPublicColorClashRoomSummaries() {
  const list = [];
  for (const room of colorClashRooms.values()) {
    if (room.isPublic && room.gameState === "LOBBY" && room.players.length < 10) {
      const host = room.players.find((p) => p.id === room.hostId) || room.players[0];
      list.push({
        roomId: room.roomId,
        roomName: room.roomName,
        hostName: host ? host.name : "Host",
        playerCount: room.players.length,
        maxPlayers: 10,
        botCount: room.botCount,
        turnTimeLimit: room.turnTimeLimit || 0,
        isPublic: room.isPublic,
        gameState: room.gameState
      });
    }
  }
  return list;
}
function generateDonkeyRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "DM";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return donkeyRooms.has(code) ? generateDonkeyRoomCode() : code;
}
function getClientDonkeyStateForPlayer(room, viewerPlayerId) {
  const sanitizedPlayers = room.players.map((p) => {
    const canSeeHand = room.gameState === "GAME_OVER" || viewerPlayerId && p.id === viewerPlayerId;
    return {
      ...p,
      hand: canSeeHand ? p.hand : [],
      handCount: p.hand.length
    };
  });
  return {
    ...room,
    players: sanitizedPlayers,
    discardedCount: room.discardedCards.length,
    discardedCards: room.discardedCards,
    turnRemainingMs: room.turnDeadline && room.gameState === "PLAYING" ? Math.max(0, room.turnDeadline - Date.now()) : null
  };
}
function getPublicDonkeyRoomSummaries() {
  const list = [];
  for (const room of donkeyRooms.values()) {
    if (room.isPublic && room.gameState === "LOBBY" && room.players.length < room.maxPlayers) {
      const host = room.players.find((p) => p.id === room.hostId) || room.players[0];
      list.push({
        roomId: room.roomId,
        roomName: room.roomName,
        hostName: host ? host.name : "Host",
        playerCount: room.players.length,
        maxPlayers: room.maxPlayers,
        botDifficulty: room.botDifficulty,
        turnTimeLimit: room.turnTimeLimit || 0,
        isPublic: room.isPublic,
        gameState: room.gameState
      });
    }
  }
  return list;
}
function getClientRoomState(room) {
  const { deck, discardPile, createdAt, ...clientState } = room;
  return {
    ...clientState,
    deckCount: deck.length,
    turnRemainingMs: room.turnDeadline && room.status === "PLAYING" ? Math.max(0, room.turnDeadline - Date.now()) : null
  };
}
function getPublicRoomSummaries() {
  const list = [];
  for (const room of rooms.values()) {
    if (room.isPublic && room.status === "WAITING" && room.players.length < room.maxPlayers) {
      const host = room.players.find((p) => p.id === room.hostId) || room.players[0];
      list.push({
        roomId: room.roomId,
        roomName: room.roomName,
        hostName: host ? host.name : "Hero",
        playerCount: room.players.length,
        maxPlayers: room.maxPlayers,
        isTeamMode: room.isTeamMode,
        isPublic: room.isPublic,
        status: room.status,
        targetRows: room.targetRows,
        turnTimeLimit: room.turnTimeLimit || 0
      });
    }
  }
  return list;
}
async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });
  app.use(express.json());
  app.use((req, res, next) => {
    const requestOrigin = req.headers.origin;
    if (requestOrigin) {
      res.header("Access-Control-Allow-Origin", requestOrigin);
      res.header("Access-Control-Allow-Credentials", "true");
      res.header("Vary", "Origin");
    } else {
      res.header("Access-Control-Allow-Origin", "*");
    }
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });
  app.get("/manifest.json", (req, res) => {
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (req.headers.origin) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.sendFile(path.join(projectRoot, "public", "manifest.json"));
  });
  app.get("/manifest-standalone.json", (req, res) => {
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (req.headers.origin) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.sendFile(path.join(projectRoot, "public", "manifest-standalone.json"));
  });
  app.get("/sw.js", (req, res) => {
    res.setHeader("Content-Type", "text/javascript; charset=utf-8");
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    if (req.headers.origin) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.sendFile(path.join(projectRoot, "public", "sw.js"));
  });
  app.use(
    express.static(path.join(projectRoot, "public"), {
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.includes("cards-themes")) {
          res.setHeader("Cache-Control", "no-cache, must-revalidate");
        } else if (filePath.endsWith(".png") || filePath.endsWith(".svg") || filePath.endsWith(".webp")) {
          res.setHeader("Cache-Control", "no-cache, must-revalidate");
        }
      }
    })
  );
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", rooms: rooms.size });
  });
  app.get("/api/refresh", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.setHeader("Clear-Site-Data", '"cache"');
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Updating Hero Card Arcade...</title>
</head>
<body style="background:#020617;color:#f8fafc;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
  <div style="font-size:20px;font-weight:800;color:#fbbf24;margin-bottom:8px;">Updating 4-in-1 Card Arcade...</div>
  <div style="font-size:13px;color:#94a3b8;">Clearing old Service Worker cache and loading latest build...</div>
  <script>
    (async function() {
      try {
        localStorage.setItem('hero_arcade_build_ver', 'v28');
      } catch (_) {}
      try {
        if ('serviceWorker' in navigator) {
          var regs = await navigator.serviceWorker.getRegistrations();
          for (var i = 0; i < regs.length; i++) {
            await regs[i].unregister();
          }
        }
      } catch (_) {}
      try {
        if ('caches' in window) {
          var keys = await caches.keys();
          for (var j = 0; j < keys.length; j++) {
            await caches.delete(keys[j]);
          }
        }
      } catch (_) {}
      window.location.replace('/?v=' + Date.now());
    })();
  </script>
</body>
</html>`);
  });
  app.get("/api/rooms", (_req, res) => {
    res.json({ rooms: getPublicRoomSummaries() });
  });
  app.get("/api/wifi-info", (req, res) => {
    const xff = req.headers["x-forwarded-for"];
    const rawIp = (Array.isArray(xff) ? xff[0] : xff) || req.socket.remoteAddress || "local";
    const netId = getNetworkIdFromIp(rawIp);
    res.json({
      networkId: netId,
      lanIps: getLocalLanIps(),
      rooms: getAllWifiRooms(netId)
    });
  });
  io.on("connection", (socket) => {
    socket.emit("lobby:rooms_list", getPublicRoomSummaries());
    const initialNetId = getSocketNetworkId(socket);
    socket.emit("wifi:rooms_update", {
      networkId: initialNetId,
      lanIps: getLocalLanIps(),
      rooms: getAllWifiRooms(initialNetId)
    });
    socket.on("wifi:list_rooms", () => {
      const netId = getSocketNetworkId(socket);
      socket.emit("wifi:rooms_update", {
        networkId: netId,
        lanIps: getLocalLanIps(),
        rooms: getAllWifiRooms(netId)
      });
    });
    socket.on("lobby:list", () => {
      socket.emit("lobby:rooms_list", getPublicRoomSummaries());
      broadcastWifiRooms(io);
    });
    socket.on(
      "room:create",
      (payload) => {
        const roomId = generateRoomCode();
        const isTeamMode = payload.isTeamMode !== void 0 ? Boolean(payload.isTeamMode) : payload.maxPlayers === 4;
        const maxPlayers = isTeamMode ? 4 : payload.maxPlayers === 2 || payload.maxPlayers === 3 || payload.maxPlayers === 4 ? payload.maxPlayers : 4;
        const targetRows = isTeamMode || maxPlayers === 2 ? 2 : 1;
        const hostPlayer = {
          id: payload.playerId,
          name: (payload.playerName || "Hero Ace").slice(0, 18),
          type: "human",
          color: "blue",
          teamId: isTeamMode ? "TEAM_1" : void 0,
          teamName: isTeamMode ? "Blue Team" : void 0,
          hand: [],
          rowsCompleted: 0,
          avatar: "ace",
          title: isTeamMode ? HERO_TITLES[0] : "Challenger 1",
          connected: true,
          socketId: socket.id
        };
        const newRoom = {
          roomId,
          roomName: (payload.roomName || `${hostPlayer.name}'s Clash`).slice(0, 28),
          hostId: hostPlayer.id,
          maxPlayers,
          isTeamMode,
          isPublic: payload.isPublic !== false,
          status: "WAITING",
          targetRows,
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          players: [hostPlayer],
          activePlayerIndex: 0,
          board: initializeBoard(),
          deck: [],
          discardPile: [],
          deckCount: 104,
          latestMove: null,
          latestMoveRecord: null,
          winner: null,
          chat: [
            {
              id: `sys-${Date.now()}`,
              senderId: "system",
              senderName: "Clash Arena",
              senderColor: "amber",
              text: `${hostPlayer.name} created lobby ${roomId}. Invite friends or add AI Bots!`,
              timestamp: Date.now()
            }
          ],
          createdAt: Date.now()
        };
        rooms.set(roomId, newRoom);
        wifiRoomMeta.set(`FIVE_IN_A_ROW_${roomId}`, {
          game: "FIVE_IN_A_ROW",
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true
        });
        socketRoomMap.set(socket.id, { roomId, playerId: hostPlayer.id });
        socket.join(roomId);
        socket.emit("room:joined", getClientRoomState(newRoom));
        io.emit("lobby:rooms_list", getPublicRoomSummaries());
        broadcastWifiRooms(io);
      }
    );
    socket.on(
      "room:join",
      (payload) => {
        const code = (payload.roomId || "").trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          socket.emit("room:error", { message: `Room "${code}" not found.` });
          return;
        }
        const existingPlayer = room.players.find((p) => p.id === payload.playerId);
        if (existingPlayer) {
          existingPlayer.connected = true;
          existingPlayer.socketId = socket.id;
          socketRoomMap.set(socket.id, { roomId: code, playerId: existingPlayer.id });
          socket.join(code);
          io.to(code).emit("room:state", getClientRoomState(room));
          socket.emit("room:joined", getClientRoomState(room));
          return;
        }
        if (room.status !== "WAITING") {
          socket.emit("room:error", { message: `Match in room "${code}" has already started.` });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          socket.emit("room:error", {
            message: `Room "${code}" is full (${room.maxPlayers}/${room.maxPlayers}).`
          });
          return;
        }
        const slotIndex = room.players.length;
        const ffaColors = ["blue", "red", "green", "amber"];
        const seatColor = room.isTeamMode ? slotIndex % 2 === 0 ? "blue" : "red" : ffaColors[slotIndex % 4];
        const newPlayer = {
          id: payload.playerId,
          name: (payload.playerName || `Hero ${slotIndex + 1}`).slice(0, 18),
          type: "human",
          color: seatColor,
          teamId: room.isTeamMode ? slotIndex % 2 === 0 ? "TEAM_1" : "TEAM_2" : void 0,
          teamName: room.isTeamMode ? slotIndex % 2 === 0 ? "Blue Team" : "Red Team" : void 0,
          hand: [],
          rowsCompleted: 0,
          avatar: "royal",
          title: room.isTeamMode ? HERO_TITLES[slotIndex % HERO_TITLES.length] : `Challenger ${slotIndex + 1}`,
          connected: true,
          socketId: socket.id
        };
        room.players.push(newPlayer);
        room.chat.push({
          id: `sys-${Date.now()}-${Math.random()}`,
          senderId: "system",
          senderName: "Clash Arena",
          senderColor: seatColor,
          text: `${newPlayer.name} joined the clash! (${room.players.length}/${room.maxPlayers})`,
          timestamp: Date.now()
        });
        socketRoomMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(code);
        socket.emit("room:joined", getClientRoomState(room));
        io.to(code).emit("room:state", getClientRoomState(room));
        io.emit("lobby:rooms_list", getPublicRoomSummaries());
        broadcastWifiRooms(io);
      }
    );
    socket.on("room:add_bot", (payload) => {
      const room = rooms.get(payload.roomId);
      if (!room || room.status !== "WAITING" || room.hostId !== payload.playerId) return;
      if (room.players.length >= room.maxPlayers) {
        socket.emit("room:error", {
          message: `Room is already at max capacity (${room.maxPlayers}/${room.maxPlayers}).`
        });
        return;
      }
      const slotIndex = room.players.length;
      const ffaColors = ["blue", "red", "green", "amber"];
      const seatColor = room.isTeamMode ? slotIndex % 2 === 0 ? "blue" : "red" : ffaColors[slotIndex % 4];
      const botNames = ["Captain Zap", "Blaze Viper", "Lady Nova", "King of Spades"];
      const usedNames = new Set(room.players.map((p) => p.name));
      const botName = botNames.find((n) => !usedNames.has(n)) || `AI Hero ${slotIndex + 1}`;
      const botPlayer = {
        id: `seq_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: botName,
        type: "ai",
        color: seatColor,
        teamId: room.isTeamMode ? slotIndex % 2 === 0 ? "TEAM_1" : "TEAM_2" : void 0,
        teamName: room.isTeamMode ? slotIndex % 2 === 0 ? "Blue Team" : "Red Team" : void 0,
        hand: [],
        rowsCompleted: 0,
        avatar: "royal",
        title: room.isTeamMode ? HERO_TITLES[slotIndex % HERO_TITLES.length] : `AI Opponent ${slotIndex}`,
        connected: true
      };
      room.players.push(botPlayer);
      room.chat.push({
        id: `sys-${Date.now()}`,
        senderId: "system",
        senderName: "Clash Arena",
        senderColor: seatColor,
        text: `\u{1F916} AI Bot ${botName} added to Seat ${slotIndex + 1} (${room.players.length}/${room.maxPlayers}).`,
        timestamp: Date.now()
      });
      io.to(room.roomId).emit("room:state", getClientRoomState(room));
      io.emit("lobby:rooms_list", getPublicRoomSummaries());
    });
    socket.on(
      "room:remove_bot",
      (payload) => {
        const room = rooms.get(payload.roomId);
        if (!room || room.status !== "WAITING" || room.hostId !== payload.playerId) return;
        room.players = room.players.filter((p) => !(p.type === "ai" && p.id === payload.botId));
        const ffaColors = ["blue", "red", "green", "amber"];
        room.players.forEach((p, idx) => {
          p.color = room.isTeamMode ? idx % 2 === 0 ? "blue" : "red" : ffaColors[idx % 4];
          p.teamId = room.isTeamMode ? idx % 2 === 0 ? "TEAM_1" : "TEAM_2" : void 0;
          p.teamName = room.isTeamMode ? idx % 2 === 0 ? "Blue Team" : "Red Team" : void 0;
        });
        io.to(room.roomId).emit("room:state", getClientRoomState(room));
        io.emit("lobby:rooms_list", getPublicRoomSummaries());
      }
    );
    socket.on(
      "room:quick_match",
      (payload) => {
        let targetRoom = null;
        for (const r of rooms.values()) {
          if (r.isPublic && r.status === "WAITING" && r.players.length < r.maxPlayers) {
            targetRoom = r;
            break;
          }
        }
        if (targetRoom) {
          const slotIndex = targetRoom.players.length;
          const ffaColors = ["blue", "red", "green", "amber"];
          const seatColor = targetRoom.isTeamMode ? slotIndex % 2 === 0 ? "blue" : "red" : ffaColors[slotIndex % 4];
          const newPlayer = {
            id: payload.playerId,
            name: (payload.playerName || `Hero ${slotIndex + 1}`).slice(0, 18),
            type: "human",
            color: seatColor,
            teamId: targetRoom.isTeamMode ? slotIndex % 2 === 0 ? "TEAM_1" : "TEAM_2" : void 0,
            teamName: targetRoom.isTeamMode ? slotIndex % 2 === 0 ? "Blue Team" : "Red Team" : void 0,
            hand: [],
            rowsCompleted: 0,
            avatar: "royal",
            title: targetRoom.isTeamMode ? HERO_TITLES[slotIndex % HERO_TITLES.length] : `Challenger ${slotIndex + 1}`,
            connected: true,
            socketId: socket.id
          };
          targetRoom.players.push(newPlayer);
          targetRoom.chat.push({
            id: `sys-${Date.now()}-${Math.random()}`,
            senderId: "system",
            senderName: "Clash Arena",
            senderColor: seatColor,
            text: `${newPlayer.name} joined via Quick Match!`,
            timestamp: Date.now()
          });
          socketRoomMap.set(socket.id, { roomId: targetRoom.roomId, playerId: newPlayer.id });
          socket.join(targetRoom.roomId);
          if (targetRoom.players.length === targetRoom.maxPlayers) {
            startMatchInRoom(targetRoom);
          }
          socket.emit("room:joined", getClientRoomState(targetRoom));
          io.to(targetRoom.roomId).emit("room:state", getClientRoomState(targetRoom));
          io.emit("lobby:rooms_list", getPublicRoomSummaries());
          if (targetRoom.status === "PLAYING") {
            scheduleFiveInARowBotTurnIfNeeded(targetRoom.roomId);
          }
        } else {
          const roomId = generateRoomCode();
          const hostPlayer = {
            id: payload.playerId,
            name: (payload.playerName || "Hero Ace").slice(0, 18),
            type: "human",
            color: "blue",
            teamId: "TEAM_1",
            teamName: "Blue Team",
            hand: [],
            rowsCompleted: 0,
            avatar: "ace",
            title: HERO_TITLES[0],
            connected: true,
            socketId: socket.id
          };
          const newRoom = {
            roomId,
            roomName: `${hostPlayer.name}'s 2v2 Clash`,
            hostId: hostPlayer.id,
            maxPlayers: 4,
            isTeamMode: true,
            isPublic: true,
            status: "WAITING",
            targetRows: 2,
            turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
            turnDeadline: null,
            players: [hostPlayer],
            activePlayerIndex: 0,
            board: initializeBoard(),
            deck: [],
            discardPile: [],
            deckCount: 104,
            latestMove: null,
            latestMoveRecord: null,
            winner: null,
            chat: [
              {
                id: `sys-${Date.now()}`,
                senderId: "system",
                senderName: "Clash Arena",
                senderColor: "amber",
                text: `Waiting for players or AI Bots in Quick Match (Code: ${roomId})...`,
                timestamp: Date.now()
              }
            ],
            createdAt: Date.now()
          };
          rooms.set(roomId, newRoom);
          socketRoomMap.set(socket.id, { roomId, playerId: hostPlayer.id });
          socket.join(roomId);
          socket.emit("room:joined", getClientRoomState(newRoom));
          io.emit("lobby:rooms_list", getPublicRoomSummaries());
        }
      }
    );
    socket.on("room:start", (payload) => {
      const room = rooms.get(payload.roomId);
      if (!room) return;
      if (room.hostId !== payload.playerId) {
        socket.emit("room:error", { message: "Only the lobby host can start the clash." });
        return;
      }
      startMatchInRoom(room);
      scheduleFiveInARowBotTurnIfNeeded(room.roomId);
      io.to(room.roomId).emit("room:state", getClientRoomState(room));
      io.emit("lobby:rooms_list", getPublicRoomSummaries());
    });
    socket.on(
      "game:move",
      (payload) => {
        const room = rooms.get(payload.roomId);
        if (!room || room.status !== "PLAYING") return;
        const activePlayer = room.players[room.activePlayerIndex];
        if (!activePlayer || activePlayer.id !== payload.playerId) {
          socket.emit("room:error", { message: "It isn't your turn!" });
          return;
        }
        const cardToPlay = activePlayer.hand.find((c) => c.id === payload.cardId);
        if (!cardToPlay) {
          socket.emit("room:error", { message: "Card not found in hand." });
          return;
        }
        const validSpaces = getPlayableSpaces(room.board, cardToPlay, activePlayer.color);
        const matchSpace = validSpaces.find(
          (sp) => sp.row === payload.targetRow && sp.col === payload.targetCol
        );
        if (!matchSpace) {
          socket.emit("room:error", { message: "Invalid board position for that card." });
          return;
        }
        const targetCell = room.board[payload.targetRow][payload.targetCol];
        let vfxPayload = null;
        const removedChipColor = matchSpace.action === "remove" ? targetCell.chip : null;
        const boardCardLabel = targetCell.card?.label || targetCell.code;
        const coordLabel = `Row ${payload.targetRow + 1}, Col ${payload.targetCol + 1}`;
        if (matchSpace.action === "place") {
          targetCell.chip = activePlayer.color;
          if (cardToPlay.jackType === "TWO_EYED") {
            vfxPayload = {
              id: `vfx-${Date.now()}`,
              text: `${activePlayer.name.toUpperCase()}: TWO-EYED JACK PLACED!`,
              subtitle: `Placed on [${boardCardLabel}] at ${coordLabel}!`,
              type: "wild"
            };
          }
        } else if (matchSpace.action === "remove") {
          targetCell.chip = null;
          targetCell.lockedInRow = false;
          targetCell.rowId = null;
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `\u{1F441}\uFE0F CHIP REMOVED: [${boardCardLabel}]!`,
            subtitle: `${activePlayer.name} removed ${(removedChipColor || "opponent").toUpperCase()} chip from [${boardCardLabel}] at ${coordLabel} with One-Eyed Jack (${cardToPlay.label})!`,
            type: "clash"
          };
        }
        room.latestMove = {
          row: payload.targetRow,
          col: payload.targetCol,
          playerColor: activePlayer.color,
          action: matchSpace.action,
          removedChipColor,
          boardCardLabel,
          coordLabel
        };
        room.latestMoveRecord = {
          player: { ...activePlayer, hand: [] },
          card: cardToPlay,
          targetRow: payload.targetRow,
          targetCol: payload.targetCol,
          action: matchSpace.action,
          removedChipColor,
          boardCardLabel,
          coordLabel,
          description: matchSpace.action === "remove" ? `\u{1F441}\uFE0F ${activePlayer.name} REMOVED ${(removedChipColor || "opponent").toUpperCase()} chip from [${boardCardLabel}] (${coordLabel}) with One-Eyed Jack (${cardToPlay.label})!` : cardToPlay.jackType === "TWO_EYED" ? `${activePlayer.name} placed Wild Two-Eyed Jack (${cardToPlay.label}) on [${boardCardLabel}] (${coordLabel})` : `${activePlayer.name} played ${cardToPlay.label} (${coordLabel})`,
          timestamp: Date.now()
        };
        room.discardPile.push(cardToPlay);
        if (room.deck.length === 0 && room.discardPile.length > 0) {
          room.deck = [...room.discardPile];
          room.discardPile = [];
        }
        const drawnCard = room.deck.shift() || null;
        activePlayer.hand = activePlayer.hand.filter((c) => c.id !== cardToPlay.id);
        if (drawnCard) {
          activePlayer.hand.push(drawnCard);
        }
        const { completedRows, updatedBoard } = detectFiveInARows(room.board);
        room.board = updatedBoard;
        const prevSeqCount = activePlayer.rowsCompleted;
        room.players.forEach((p) => {
          p.rowsCompleted = completedRows.filter((s) => s.color === p.color).length;
        });
        if (activePlayer.rowsCompleted > prevSeqCount) {
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${activePlayer.name.toUpperCase()}: 5-IN-A-ROW ${activePlayer.rowsCompleted}/${room.targetRows} COMPLETED!`,
            type: "row5"
          };
        }
        if (activePlayer.rowsCompleted >= room.targetRows) {
          room.status = "GAME_OVER";
          room.winner = activePlayer;
          const teamTitle = activePlayer.color === "blue" ? "BLUE TEAM (TEAM 1)" : "RED TEAM (TEAM 2)";
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${teamTitle} WINS!`,
            type: "victory"
          };
          room.chat.push({
            id: `sys-${Date.now()}`,
            senderId: "system",
            senderName: "Clash Arena",
            senderColor: activePlayer.color,
            text: `\u{1F3C6} ${teamTitle} completed ${activePlayer.rowsCompleted} 5-in-a-rows and won the 2v2 Clash!`,
            timestamp: Date.now()
          });
        } else {
          room.activePlayerIndex = (room.activePlayerIndex + 1) % room.players.length;
        }
        room.lastVfx = vfxPayload;
        scheduleFiveInARowBotTurnIfNeeded(room.roomId);
        io.to(room.roomId).emit("room:state", getClientRoomState(room));
      }
    );
    socket.on(
      "game:discard_dead",
      (payload) => {
        const room = rooms.get(payload.roomId);
        if (!room || room.status !== "PLAYING") return;
        const activePlayer = room.players[room.activePlayerIndex];
        if (!activePlayer || activePlayer.id !== payload.playerId) return;
        const deadCard = activePlayer.hand.find((c) => c.id === payload.cardId);
        if (!deadCard || !isDeadCard(room.board, deadCard)) return;
        room.discardPile.push(deadCard);
        if (room.deck.length === 0 && room.discardPile.length > 0) {
          room.deck = [...room.discardPile];
          room.discardPile = [];
        }
        const replacement = room.deck.shift() || null;
        activePlayer.hand = activePlayer.hand.filter((c) => c.id !== deadCard.id);
        if (replacement) {
          activePlayer.hand.push(replacement);
        }
        room.latestMoveRecord = {
          player: { ...activePlayer, hand: [] },
          card: deadCard,
          targetRow: -1,
          targetCol: -1,
          action: "place",
          description: `${activePlayer.name} swapped dead card ${deadCard.label}`,
          timestamp: Date.now()
        };
        room.lastVfx = {
          id: `vfx-${Date.now()}`,
          text: `${activePlayer.name.toUpperCase()}: DEAD CARD SWAPPED!`,
          type: "slam"
        };
        io.to(room.roomId).emit("room:state", getClientRoomState(room));
      }
    );
    socket.on("room:rematch", (payload) => {
      const room = rooms.get(payload.roomId);
      if (!room) return;
      startMatchInRoom(room);
      room.chat.push({
        id: `sys-${Date.now()}`,
        senderId: "system",
        senderName: "Clash Arena",
        senderColor: "amber",
        text: `\u{1F504} 2v2 Rematch started! Let the Team Clash begin!`,
        timestamp: Date.now()
      });
      scheduleFiveInARowBotTurnIfNeeded(room.roomId);
      io.to(room.roomId).emit("room:state", getClientRoomState(room));
    });
    socket.on(
      "room:chat",
      (payload) => {
        const room = rooms.get(payload.roomId);
        if (!room) return;
        const sender = room.players.find((p) => p.id === payload.playerId);
        if (!sender || !payload.text.trim()) return;
        const msg = {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          senderColor: sender.color,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now()
        };
        room.chat.push(msg);
        if (room.chat.length > 50) {
          room.chat.shift();
        }
        io.to(room.roomId).emit("room:state", getClientRoomState(room));
        const seatedBots = room.players.filter((p) => p.type === "ai");
        if (sender.type !== "ai" && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = msg.text;
          setTimeout(() => {
            const latestRoom = rooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter((p) => p.type === "ai");
            if (activeBots.length === 0) return;
            const reply = buildBotChatReply(
              "FIVE_IN_A_ROW",
              userText,
              activeBots.map((b) => b.name)
            );
            const botPlayer = activeBots.find((b) => b.name === reply.senderName) || activeBots[0];
            latestRoom.chat.push({
              id: `msg-bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              senderColor: botPlayer.color,
              text: reply.text,
              timestamp: Date.now()
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            io.to(roomIdCopy).emit("room:state", getClientRoomState(latestRoom));
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );
    socket.on("room:leave", (payload) => {
      handlePlayerLeave(socket.id, payload.roomId, payload.playerId);
    });
    socket.on("disconnect", () => {
      const info = socketRoomMap.get(socket.id);
      if (info) {
        handlePlayerLeave(socket.id, info.roomId, info.playerId);
        socketRoomMap.delete(socket.id);
      }
      const faInfo = socketStayAliveMap.get(socket.id);
      if (faInfo) {
        handleStayAliveLeave(socket.id, faInfo.roomId, faInfo.playerId);
        socketStayAliveMap.delete(socket.id);
      }
      const colorClashInfo = socketColorClashMap.get(socket.id);
      if (colorClashInfo) {
        handleColorClashLeave(socket.id, colorClashInfo.roomId, colorClashInfo.playerId);
        socketColorClashMap.delete(socket.id);
      }
      const donkeyInfo = socketDonkeyMap.get(socket.id);
      if (donkeyInfo) {
        const dRoom = donkeyRooms.get(donkeyInfo.roomId);
        if (dRoom) {
          const p = dRoom.players.find((pl) => pl.id === donkeyInfo.playerId);
          if (p) {
            p.connected = false;
            if (dRoom.gameState === "LOBBY") {
              handleDonkeyLeave(socket.id, donkeyInfo.roomId, donkeyInfo.playerId);
            } else if (dRoom.gameState === "PLAYING") {
              const anyOtherHuman = dRoom.players.some(
                (pl) => pl.id !== p.id && !pl.isBot && pl.connected
              );
              if (!anyOtherHuman) {
                const t = donkeyBotTimers.get(dRoom.roomId);
                if (t) clearTimeout(t);
                donkeyBotTimers.delete(dRoom.roomId);
                donkeyRooms.delete(dRoom.roomId);
              } else {
                p.isBot = true;
                p.botDifficulty = "medium";
                if (!p.name.includes("(Bot)")) {
                  p.name = `${p.name.slice(0, 12)} (Bot)`;
                }
                dRoom.lastEventBanner = `${p.name} disconnected and was replaced by a Medium AI Bot.`;
                if (dRoom.hostId === p.id) {
                  const nextHuman = dRoom.players.find((pl) => !pl.isBot && pl.connected);
                  if (nextHuman) dRoom.hostId = nextHuman.id;
                }
                broadcastDonkeyRoomState(dRoom);
                scheduleDonkeyBotTurnIfNeeded(dRoom.roomId);
              }
            } else {
              broadcastDonkeyRoomState(dRoom);
            }
          }
        }
        socketDonkeyMap.delete(socket.id);
      }
    });
    socket.on(
      "fa:create_room",
      (payload) => {
        const roomId = generateFourCharCode();
        const botDifficulty = payload.botDifficulty || "medium";
        const host = {
          id: payload.playerId,
          name: (payload.playerName || "Hero Player").slice(0, 18),
          isBot: false,
          botDifficulty,
          lives: 5,
          hand: [],
          avatarColor: PLAYER_COLORS[0],
          team: "ALPHA",
          eliminated: false,
          connected: true,
          socketId: socket.id
        };
        const newRoom = {
          roomId,
          hostId: host.id,
          status: "WAITING",
          variant: payload.variant || "standard",
          botDifficulty,
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          players: [host],
          activePlayerIndex: 0,
          direction: 1,
          runningTotal: 0,
          teamLives: { ALPHA: 5, OMEGA: 5 },
          deck: [],
          discardPile: [],
          deckCount: 108,
          topDiscard: null,
          lastPlayedBy: null,
          bombReport: null,
          roundNumber: 1,
          actionLog: [`Lobby ${roomId} created by ${host.name}. Add Bots or share code!`],
          lastVfx: null,
          chat: [],
          winner: null
        };
        stayAliveRooms.set(roomId, newRoom);
        wifiRoomMeta.set(`STAY_ALIVE_${roomId}`, {
          game: "STAY_ALIVE",
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true
        });
        socketStayAliveMap.set(socket.id, { roomId, playerId: host.id });
        socket.join(`fa_${roomId}`);
        socket.emit("fa:state", getClientStayAliveState(newRoom));
        broadcastWifiRooms(io);
      }
    );
    socket.on(
      "fa:join_room",
      (payload) => {
        const code = (payload.roomId || "").trim().toUpperCase();
        const room = stayAliveRooms.get(code);
        if (!room) {
          socket.emit("fa:error", { message: `Stay Alive Room "${code}" not found.` });
          return;
        }
        const existing = room.players.find((p) => p.id === payload.playerId);
        if (existing) {
          existing.connected = true;
          existing.socketId = socket.id;
          socketStayAliveMap.set(socket.id, { roomId: code, playerId: existing.id });
          socket.join(`fa_${code}`);
          io.to(`fa_${code}`).emit("fa:state", getClientStayAliveState(room));
          return;
        }
        if (room.status !== "WAITING") {
          socket.emit("fa:error", { message: `Match in room "${code}" is already in progress.` });
          return;
        }
        if (room.players.length >= 6) {
          socket.emit("fa:error", { message: `Room "${code}" is full (6/6 players max).` });
          return;
        }
        const slotIdx = room.players.length;
        const newPlayer = {
          id: payload.playerId,
          name: (payload.playerName || `Hero ${slotIdx + 1}`).slice(0, 18),
          isBot: false,
          lives: 5,
          hand: [],
          avatarColor: PLAYER_COLORS[slotIdx % PLAYER_COLORS.length],
          team: slotIdx % 2 === 0 ? "ALPHA" : "OMEGA",
          eliminated: false,
          connected: true,
          socketId: socket.id
        };
        room.players.push(newPlayer);
        room.actionLog = [
          `${newPlayer.name} joined room ${code}! (${room.players.length}/6)`,
          ...room.actionLog
        ];
        socketStayAliveMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(`fa_${code}`);
        io.to(`fa_${code}`).emit("fa:state", getClientStayAliveState(room));
        broadcastWifiRooms(io);
      }
    );
    socket.on("fa:add_bot", (payload) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.status !== "WAITING" || room.hostId !== payload.playerId) return;
      if (room.players.length >= 6) {
        socket.emit("fa:error", { message: "Maximum of 6 players reached!" });
        return;
      }
      const usedNames = new Set(room.players.map((p) => p.name));
      const botName = BOT_HERO_NAMES.find((n) => !usedNames.has(n)) || `AI Bot ${room.players.length}`;
      const slotIdx = room.players.length;
      const botPlayer = {
        id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: botName,
        isBot: true,
        lives: 5,
        hand: [],
        avatarColor: PLAYER_COLORS[slotIdx % PLAYER_COLORS.length],
        team: slotIdx % 2 === 0 ? "ALPHA" : "OMEGA",
        eliminated: false,
        connected: true
      };
      room.players.push(botPlayer);
      room.actionLog = [`\u{1F916} Added AI Bot ${botName} (${room.players.length}/6).`, ...room.actionLog];
      io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(room));
    });
    socket.on("fa:remove_bot", (payload) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.status !== "WAITING" || room.hostId !== payload.playerId) return;
      room.players = room.players.filter((p) => !(p.isBot && p.id === payload.botId));
      room.players.forEach((p, idx) => {
        p.avatarColor = PLAYER_COLORS[idx % PLAYER_COLORS.length];
        p.team = idx % 2 === 0 ? "ALPHA" : "OMEGA";
      });
      io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(room));
    });
    socket.on(
      "fa:set_variant",
      (payload) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room || room.status !== "WAITING" || room.hostId !== payload.playerId) return;
        room.variant = payload.variant;
        io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(room));
      }
    );
    socket.on(
      "fa:set_difficulty",
      (payload) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room) return;
        room.botDifficulty = payload.botDifficulty;
        room.players.forEach((p) => {
          if (p.isBot) p.botDifficulty = payload.botDifficulty;
        });
        io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(room));
      }
    );
    socket.on("fa:start_match", (payload) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.hostId !== payload.playerId) return;
      if (room.players.length < 2 && room.variant !== "team") {
        socket.emit("fa:error", { message: "Need at least 2 players (or Add a Bot) to start!" });
        return;
      }
      const started = startStayAliveMatch(
        room.roomId,
        room.hostId,
        room.players,
        room.variant,
        room.botDifficulty || "medium"
      );
      started.chat = room.chat || [];
      started.turnTimeLimit = room.turnTimeLimit ?? 30;
      stayAliveRooms.set(room.roomId, started);
      scheduleStayAliveBotTurnIfNeeded(room.roomId);
      io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(started));
    });
    socket.on(
      "fa:play_card",
      (payload) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room || room.status !== "PLAYING") return;
        const nextState = applyPlayCard(room, payload.playerId, payload.cardId);
        nextState.chat = room.chat || [];
        nextState.turnTimeLimit = room.turnTimeLimit ?? 0;
        stayAliveRooms.set(room.roomId, nextState);
        scheduleStayAliveBotTurnIfNeeded(room.roomId);
        io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(nextState));
      }
    );
    socket.on("fa:bust", (payload) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.status !== "PLAYING") return;
      const nextState = applyPlayerBust(room, payload.playerId);
      nextState.chat = room.chat || [];
      nextState.turnTimeLimit = room.turnTimeLimit ?? 0;
      stayAliveRooms.set(room.roomId, nextState);
      scheduleStayAliveBotTurnIfNeeded(room.roomId);
      io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(nextState));
    });
    socket.on("fa:rematch", (payload) => {
      const room = stayAliveRooms.get(payload.roomId);
      if (!room || room.players.length < 2 && room.variant !== "team") return;
      const started = startStayAliveMatch(
        room.roomId,
        room.hostId,
        room.players,
        room.variant,
        room.botDifficulty || "medium"
      );
      started.chat = room.chat || [];
      started.turnTimeLimit = room.turnTimeLimit ?? 30;
      stayAliveRooms.set(room.roomId, started);
      scheduleStayAliveBotTurnIfNeeded(room.roomId);
      io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(started));
    });
    socket.on(
      "fa:chat",
      (payload) => {
        const room = stayAliveRooms.get(payload.roomId);
        if (!room || !payload.text?.trim()) return;
        const sender = room.players.find((p) => p.id === payload.playerId);
        if (!sender) return;
        if (!room.chat) room.chat = [];
        room.chat.push({
          id: `fa_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now()
        });
        if (room.chat.length > 50) room.chat.shift();
        io.to(`fa_${room.roomId}`).emit("fa:state", getClientStayAliveState(room));
        const seatedBots = room.players.filter((p) => p.isBot);
        if (!sender.isBot && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = payload.text.trim().slice(0, 140);
          setTimeout(() => {
            const latestRoom = stayAliveRooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter((p) => p.isBot && !p.eliminated);
            const pool = activeBots.length > 0 ? activeBots : latestRoom.players.filter((p) => p.isBot);
            if (pool.length === 0) return;
            const reply = buildBotChatReply(
              "STAY_ALIVE",
              userText,
              pool.map((b) => b.name)
            );
            const botPlayer = pool.find((b) => b.name === reply.senderName) || pool[0];
            if (!latestRoom.chat) latestRoom.chat = [];
            latestRoom.chat.push({
              id: `fa_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              text: reply.text,
              timestamp: Date.now()
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            io.to(`fa_${roomIdCopy}`).emit("fa:state", getClientStayAliveState(latestRoom));
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );
    socket.on("fa:leave_room", (payload) => {
      handleStayAliveLeave(socket.id, payload.roomId, payload.playerId);
    });
    socket.on("cc:list_rooms", () => {
      socket.emit("cc:rooms_list", getPublicColorClashRoomSummaries());
    });
    socket.on(
      "cc:create_room",
      (payload) => {
        const roomId = generateColorClashRoomCode();
        const chosenAvatar = getColorClashAvatarById(payload.avatarId, 0);
        const host = {
          id: payload.playerId,
          name: (payload.playerName || chosenAvatar.name || "Alex").slice(0, 18),
          hand: [],
          isBot: false,
          score: 0,
          avatarColor: chosenAvatar.ringColor || COLOR_CLASH_AVATAR_COLORS[0],
          avatarId: chosenAvatar.id,
          calledColorClash: false,
          colorClashGraceUntil: 0,
          connected: true,
          socketId: socket.id
        };
        const botCount = Math.min(9, Math.max(0, payload.botCount ?? 2));
        const newRoom = {
          roomId,
          roomName: (payload.roomName || `${host.name}'s Color Clash Table`).slice(0, 28),
          hostId: host.id,
          isPublic: payload.isPublic !== false,
          maxPlayers: 10,
          botCount,
          botDifficulty: payload.botDifficulty || "easy",
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          gameState: "LOBBY",
          deck: [],
          discardPile: [],
          players: [host],
          currentTurn: 0,
          direction: 1,
          currentColor: "red",
          pendingDrawnCard: null,
          awaitingInitialColorFrom: null,
          lastActionText: `Room ${roomId} created by ${host.name}. Share the code or add AI Bots!`,
          lastEventBanner: null,
          winner: null,
          roundPointsWon: 0,
          chat: [
            {
              id: `sys_${Date.now()}`,
              senderId: "system",
              senderName: "Color Clash Arena",
              text: `${host.name} created room ${roomId}.`,
              timestamp: Date.now()
            }
          ]
        };
        colorClashRooms.set(roomId, newRoom);
        wifiRoomMeta.set(`COLOR_CLASH_${roomId}`, {
          game: "COLOR_CLASH",
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true
        });
        socketColorClashMap.set(socket.id, { roomId, playerId: host.id });
        socket.join(`cc_${roomId}`);
        socket.emit("cc:state", getClientColorClashState(newRoom));
        io.emit("cc:rooms_list", getPublicColorClashRoomSummaries());
        broadcastWifiRooms(io);
      }
    );
    socket.on(
      "cc:join_room",
      (payload) => {
        const code = (payload.roomId || "").trim().toUpperCase();
        const room = colorClashRooms.get(code);
        if (!room) {
          socket.emit("cc:error", { message: `Color Clash Room "${code}" not found.` });
          return;
        }
        const existing = room.players.find((p) => p.id === payload.playerId);
        if (existing) {
          existing.connected = true;
          existing.socketId = socket.id;
          if (payload.avatarId) {
            const av = getColorClashAvatarById(payload.avatarId);
            existing.avatarId = av.id;
            existing.avatarColor = av.ringColor;
          }
          socketColorClashMap.set(socket.id, { roomId: code, playerId: existing.id });
          socket.join(`cc_${code}`);
          io.to(`cc_${code}`).emit("cc:state", getClientColorClashState(room));
          return;
        }
        if (room.gameState !== "LOBBY") {
          socket.emit("cc:error", { message: `Match in room "${code}" has already started.` });
          return;
        }
        const humanPlayers = room.players.filter((p) => !p.isBot);
        if (humanPlayers.length >= 10) {
          socket.emit("cc:error", { message: `Room "${code}" is full (10/10 players).` });
          return;
        }
        const slotIdx = room.players.length;
        const chosenAvatar = getColorClashAvatarById(payload.avatarId, slotIdx);
        const newPlayer = {
          id: payload.playerId,
          name: (payload.playerName || chosenAvatar.name || `Player ${slotIdx + 1}`).slice(0, 18),
          hand: [],
          isBot: false,
          score: 0,
          avatarColor: chosenAvatar.ringColor || COLOR_CLASH_AVATAR_COLORS[slotIdx % COLOR_CLASH_AVATAR_COLORS.length],
          avatarId: chosenAvatar.id,
          calledColorClash: false,
          colorClashGraceUntil: 0,
          connected: true,
          socketId: socket.id
        };
        room.players.push(newPlayer);
        if (room.players.length + room.botCount > 10) {
          room.botCount = Math.max(0, 10 - room.players.length);
        }
        room.chat.push({
          id: `sys_${Date.now()}`,
          senderId: "system",
          senderName: "Color Clash Arena",
          text: `${newPlayer.name} joined room ${code}!`,
          timestamp: Date.now()
        });
        socketColorClashMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(`cc_${code}`);
        io.to(`cc_${code}`).emit("cc:state", getClientColorClashState(room));
        io.emit("cc:rooms_list", getPublicColorClashRoomSummaries());
        broadcastWifiRooms(io);
      }
    );
    socket.on(
      "cc:set_bot_count",
      (payload) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== "LOBBY" || room.hostId !== payload.playerId) return;
        const humanCount = room.players.filter((p) => !p.isBot).length;
        const maxBots = Math.max(0, 10 - humanCount);
        room.botCount = Math.min(maxBots, Math.max(0, payload.botCount));
        io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(room));
        io.emit("cc:rooms_list", getPublicColorClashRoomSummaries());
      }
    );
    socket.on(
      "cc:set_bot_difficulty",
      (payload) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.hostId !== payload.playerId) return;
        if (["easy", "medium", "hard"].includes(payload.botDifficulty)) {
          room.botDifficulty = payload.botDifficulty;
          io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(room));
        }
      }
    );
    socket.on("cc:start", (payload) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.hostId !== payload.playerId) return;
      const humanPlayers = room.players.filter((p) => !p.isBot);
      const totalBots = Math.min(10 - humanPlayers.length, Math.max(0, room.botCount));
      if (humanPlayers.length + totalBots < 2) {
        socket.emit("cc:error", {
          message: "Need at least 2 total players (add at least 1 AI Bot or wait for a friend)."
        });
        return;
      }
      const fullPlayers = [...humanPlayers];
      const usedAvatarIds = new Set(fullPlayers.map((p) => p.avatarId).filter(Boolean));
      const usedNames = new Set(fullPlayers.map((p) => p.name));
      for (let i = 0; i < totalBots; i++) {
        const botAvatar = COLOR_CLASH_CHARACTER_AVATARS.find((a) => !usedAvatarIds.has(a.id) && !usedNames.has(a.name)) || COLOR_CLASH_CHARACTER_AVATARS[(fullPlayers.length + i) % COLOR_CLASH_CHARACTER_AVATARS.length];
        usedAvatarIds.add(botAvatar.id);
        const botName = !usedNames.has(botAvatar.name) ? botAvatar.name : COLOR_CLASH_BOT_NAMES.find((n) => !usedNames.has(n)) || `AI Bot ${i + 1}`;
        usedNames.add(botName);
        fullPlayers.push({
          id: `cc_bot_${i + 1}_${Date.now()}`,
          name: botName,
          hand: [],
          isBot: true,
          score: 0,
          avatarColor: botAvatar.ringColor,
          avatarId: botAvatar.id,
          calledColorClash: false,
          colorClashGraceUntil: 0,
          connected: true
        });
      }
      const started = initializeColorClashMatch({
        ...room,
        players: fullPlayers
      });
      colorClashRooms.set(room.roomId, started);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(started));
      io.emit("cc:rooms_list", getPublicColorClashRoomSummaries());
    });
    socket.on(
      "cc:play_card",
      (payload) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== "PLAYING") return;
        const res = applyColorClashPlayCard(
          room,
          payload.playerId,
          payload.cardId,
          payload.chosenColor
        );
        if (res.error) {
          socket.emit("cc:error", { message: res.error });
          return;
        }
        colorClashRooms.set(room.roomId, res.nextState);
        scheduleColorClashBotTurnIfNeeded(room.roomId);
        io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(res.nextState));
      }
    );
    socket.on("cc:draw_card", (payload) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.gameState !== "PLAYING") return;
      const res = applyColorClashDrawCard(room, payload.playerId);
      if (res.error) {
        socket.emit("cc:error", { message: res.error });
        return;
      }
      colorClashRooms.set(room.roomId, res.nextState);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(res.nextState));
    });
    socket.on("cc:keep_drawn", (payload) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.gameState !== "PLAYING") return;
      const nextState = applyColorClashKeepDrawnCard(room, payload.playerId);
      colorClashRooms.set(room.roomId, nextState);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(nextState));
    });
    socket.on(
      "cc:choose_initial_color",
      (payload) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== "PLAYING") return;
        const nextState = applyInitialWildColor(room, payload.playerId, payload.color);
        colorClashRooms.set(room.roomId, nextState);
        scheduleColorClashBotTurnIfNeeded(room.roomId);
        io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(nextState));
      }
    );
    socket.on("cc:call_clash", (payload) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.gameState !== "PLAYING") return;
      const nextState = applyCallColorClash(room, payload.playerId);
      colorClashRooms.set(room.roomId, nextState);
      io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(nextState));
    });
    socket.on(
      "cc:catch_clash",
      (payload) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || room.gameState !== "PLAYING") return;
        const nextState = applyCatchColorClashFailure(
          room,
          payload.catcherId,
          payload.targetId
        );
        colorClashRooms.set(room.roomId, nextState);
        io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(nextState));
      }
    );
    socket.on("cc:rematch", (payload) => {
      const room = colorClashRooms.get(payload.roomId);
      if (!room || room.players.length < 2) return;
      const restarted = initializeColorClashMatch(room);
      colorClashRooms.set(room.roomId, restarted);
      scheduleColorClashBotTurnIfNeeded(room.roomId);
      io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(restarted));
    });
    socket.on(
      "cc:chat",
      (payload) => {
        const room = colorClashRooms.get(payload.roomId);
        if (!room || !payload.text?.trim()) return;
        const sender = room.players.find((p) => p.id === payload.playerId);
        if (!sender) return;
        room.chat.push({
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now()
        });
        if (room.chat.length > 50) room.chat.shift();
        io.to(`cc_${room.roomId}`).emit("cc:state", getClientColorClashState(room));
        const seatedBots = room.players.filter((p) => p.isBot);
        if (!sender.isBot && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = payload.text.trim().slice(0, 140);
          setTimeout(() => {
            const latestRoom = colorClashRooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter((p) => p.isBot);
            if (activeBots.length === 0) return;
            const reply = buildBotChatReply(
              "COLOR_CLASH",
              userText,
              activeBots.map((b) => b.name)
            );
            const botPlayer = activeBots.find((b) => b.name === reply.senderName) || activeBots[0];
            latestRoom.chat.push({
              id: `cc_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              text: reply.text,
              timestamp: Date.now()
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            io.to(`cc_${roomIdCopy}`).emit("cc:state", getClientColorClashState(latestRoom));
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );
    socket.on("cc:leave_room", (payload) => {
      handleColorClashLeave(socket.id, payload.roomId, payload.playerId);
    });
    socket.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
    socket.on("donkey:list_rooms", () => {
      socket.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
    });
    socket.on(
      "donkey:create_room",
      (payload) => {
        const roomId = generateDonkeyRoomCode();
        const maxPlayers = Math.min(6, Math.max(3, Number(payload.maxPlayers ?? 4)));
        const botDifficulty = payload.botDifficulty === "easy" || payload.botDifficulty === "medium" || payload.botDifficulty === "hard" ? payload.botDifficulty : "medium";
        const hostPlayer = {
          id: payload.playerId,
          name: (payload.playerName || "Lord Ace").slice(0, 18),
          avatarId: payload.avatarId || DONKEY_AVATARS[0].id,
          isBot: false,
          botDifficulty,
          hand: [],
          handCount: 0,
          isSafe: false,
          safeRank: null,
          isDonkey: false,
          isReady: true,
          connected: true,
          socketId: socket.id
        };
        const newRoom = {
          roomId,
          roomName: (payload.roomName || `${hostPlayer.name}'s Room`).slice(0, 28),
          hostId: hostPlayer.id,
          isPublic: payload.isPublic !== false,
          maxPlayers,
          botDifficulty,
          turnTimeLimit: normalizeTurnLimit(payload.turnTimeLimit, 30),
          turnDeadline: null,
          gameState: "LOBBY",
          players: [hostPlayer],
          currentTurnIndex: 0,
          trickLeaderIndex: 0,
          ledSuit: null,
          currentTrick: [],
          ActiveTrickParticipants: [],
          discardedCards: [],
          knownVoidSuits: {},
          isFirstTurnOfRound: true,
          safeOrder: [],
          donkeyPlayerId: null,
          lastCompletedTrick: null,
          lastEventBanner: `Room ${roomId} created by ${hostPlayer.name}. Waiting for players or AI bots...`,
          roundNumber: 0,
          chat: [
            {
              id: `dm_sys_${Date.now()}`,
              senderId: "system",
              senderName: "Game Host",
              text: `Invite ID ${roomId} opened! Up to ${maxPlayers} players can join.`,
              timestamp: Date.now()
            }
          ]
        };
        donkeyRooms.set(roomId, newRoom);
        wifiRoomMeta.set(`DONKEY_${roomId}`, {
          game: "DONKEY",
          roomId,
          networkId: getSocketNetworkId(socket),
          isLocalWifi: true
        });
        socketDonkeyMap.set(socket.id, { roomId, playerId: hostPlayer.id });
        socket.join(`donkey_${roomId}`);
        broadcastDonkeyRoomState(newRoom);
        io.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
        broadcastWifiRooms(io);
      }
    );
    socket.on(
      "donkey:join_room",
      (payload) => {
        const code = (payload.roomId || "").trim().toUpperCase();
        const room = donkeyRooms.get(code);
        if (!room) {
          socket.emit("donkey:error", { message: `Donkey Clash room "${code}" not found.` });
          return;
        }
        const existing = room.players.find((p) => p.id === payload.playerId);
        if (existing) {
          existing.connected = true;
          existing.isBot = false;
          existing.socketId = socket.id;
          if (payload.avatarId) existing.avatarId = payload.avatarId;
          socketDonkeyMap.set(socket.id, { roomId: code, playerId: existing.id });
          socket.join(`donkey_${code}`);
          broadcastDonkeyRoomState(room);
          return;
        }
        if (room.gameState !== "LOBBY") {
          socket.emit("donkey:error", { message: `Game in room "${code}" has already started.` });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          socket.emit("donkey:error", {
            message: `Room "${code}" is full (${room.maxPlayers}/${room.maxPlayers}).`
          });
          return;
        }
        const avatar = DONKEY_AVATARS.find((a) => a.id === payload.avatarId) || DONKEY_AVATARS[room.players.length % DONKEY_AVATARS.length];
        const newPlayer = {
          id: payload.playerId,
          name: (payload.playerName || `Guest ${room.players.length + 1}`).slice(0, 18),
          avatarId: avatar.id,
          isBot: false,
          botDifficulty: room.botDifficulty,
          hand: [],
          handCount: 0,
          isSafe: false,
          safeRank: null,
          isDonkey: false,
          isReady: true,
          connected: true,
          socketId: socket.id
        };
        room.players.push(newPlayer);
        room.chat.push({
          id: `dm_sys_${Date.now()}`,
          senderId: "system",
          senderName: "Game Host",
          text: `${newPlayer.name} joined the table (${room.players.length}/${room.maxPlayers}).`,
          timestamp: Date.now()
        });
        socketDonkeyMap.set(socket.id, { roomId: code, playerId: newPlayer.id });
        socket.join(`donkey_${code}`);
        broadcastDonkeyRoomState(room);
        io.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
        broadcastWifiRooms(io);
      }
    );
    socket.on(
      "donkey:toggle_ready",
      (payload) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== "LOBBY") return;
        const player = room.players.find((p) => p.id === payload.playerId);
        if (!player) return;
        player.isReady = !player.isReady;
        broadcastDonkeyRoomState(room);
      }
    );
    socket.on(
      "donkey:update_settings",
      (payload) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== "LOBBY" || room.hostId !== payload.playerId) return;
        if (payload.maxPlayers !== void 0) {
          room.maxPlayers = Math.min(6, Math.max(3, Number(payload.maxPlayers)));
          if (room.players.length > room.maxPlayers) {
            while (room.players.length > room.maxPlayers) {
              const lastBotIdx = room.players.map((p) => p.isBot).lastIndexOf(true);
              if (lastBotIdx !== -1) {
                room.players.splice(lastBotIdx, 1);
              } else {
                break;
              }
            }
          }
        }
        if (payload.botDifficulty === "easy" || payload.botDifficulty === "medium" || payload.botDifficulty === "hard") {
          room.botDifficulty = payload.botDifficulty;
          room.players.forEach((p) => {
            if (p.isBot) p.botDifficulty = room.botDifficulty;
          });
        }
        broadcastDonkeyRoomState(room);
        io.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
      }
    );
    socket.on("donkey:add_bot", (payload) => {
      const room = donkeyRooms.get(payload.roomId);
      if (!room || room.gameState !== "LOBBY" || room.hostId !== payload.playerId) return;
      if (room.players.length >= room.maxPlayers) {
        socket.emit("donkey:error", {
          message: `Table is full (${room.maxPlayers}/${room.maxPlayers}). Increase Max Players to add more bots.`
        });
        return;
      }
      const usedNames = new Set(room.players.map((p) => p.name));
      const botName = DONKEY_BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot ${room.players.length + 1}`;
      const avatar = DONKEY_AVATARS[room.players.length % DONKEY_AVATARS.length];
      room.players.push({
        id: `donkey_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: botName,
        avatarId: avatar.id,
        isBot: true,
        botDifficulty: room.botDifficulty,
        hand: [],
        handCount: 0,
        isSafe: false,
        safeRank: null,
        isDonkey: false,
        isReady: true,
        connected: true
      });
      broadcastDonkeyRoomState(room);
      io.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
    });
    socket.on(
      "donkey:kick_player",
      (payload) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== "LOBBY" || room.hostId !== payload.hostId) return;
        if (payload.targetId === room.hostId) return;
        const target = room.players.find((p) => p.id === payload.targetId);
        if (!target) return;
        room.players = room.players.filter((p) => p.id !== payload.targetId);
        if (target.socketId) {
          io.to(target.socketId).emit("donkey:kicked", {
            message: "You were removed from the room by the host."
          });
          socketDonkeyMap.delete(target.socketId);
        }
        broadcastDonkeyRoomState(room);
        io.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
      }
    );
    socket.on("donkey:start_game", (payload) => {
      const room = donkeyRooms.get(payload.roomId);
      if (!room || room.hostId !== payload.playerId) return;
      const started = initializeDonkeyMatch(room);
      donkeyRooms.set(room.roomId, started);
      scheduleDonkeyBotTurnIfNeeded(room.roomId);
      broadcastDonkeyRoomState(started);
      io.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
    });
    socket.on(
      "donkey:play_card",
      (payload) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || room.gameState !== "PLAYING") return;
        const res = applyDonkeyPlayCard(room, payload.playerId, payload.cardId);
        if (res.error) {
          socket.emit("donkey:error", { message: res.error });
          return;
        }
        donkeyRooms.set(room.roomId, res.nextState);
        scheduleDonkeyBotTurnIfNeeded(room.roomId);
        broadcastDonkeyRoomState(res.nextState);
      }
    );
    socket.on("donkey:rematch", (payload) => {
      const room = donkeyRooms.get(payload.roomId);
      if (!room) return;
      const restarted = initializeDonkeyMatch(room);
      donkeyRooms.set(room.roomId, restarted);
      scheduleDonkeyBotTurnIfNeeded(room.roomId);
      broadcastDonkeyRoomState(restarted);
    });
    socket.on(
      "donkey:chat",
      (payload) => {
        const room = donkeyRooms.get(payload.roomId);
        if (!room || !payload.text?.trim()) return;
        const sender = room.players.find((p) => p.id === payload.playerId);
        if (!sender) return;
        room.chat.push({
          id: `dm_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: sender.id,
          senderName: sender.name,
          text: payload.text.trim().slice(0, 140),
          timestamp: Date.now()
        });
        if (room.chat.length > 50) room.chat.shift();
        broadcastDonkeyRoomState(room);
        const seatedBots = room.players.filter((p) => p.isBot);
        if (!sender.isBot && seatedBots.length > 0) {
          const roomIdCopy = room.roomId;
          const userText = payload.text.trim().slice(0, 140);
          setTimeout(() => {
            const latestRoom = donkeyRooms.get(roomIdCopy);
            if (!latestRoom) return;
            const activeBots = latestRoom.players.filter((p) => p.isBot);
            if (activeBots.length === 0) return;
            const reply = buildBotChatReply(
              "DONKEY",
              userText,
              activeBots.map((b) => b.name)
            );
            const botPlayer = activeBots.find((b) => b.name === reply.senderName) || activeBots[0];
            latestRoom.chat.push({
              id: `dm_bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              senderId: botPlayer.id,
              senderName: botPlayer.name,
              text: reply.text,
              timestamp: Date.now()
            });
            if (latestRoom.chat.length > 50) latestRoom.chat.shift();
            broadcastDonkeyRoomState(latestRoom);
          }, 1150 + Math.floor(Math.random() * 400));
        }
      }
    );
    socket.on("donkey:leave_room", (payload) => {
      handleDonkeyLeave(socket.id, payload.roomId, payload.playerId);
    });
  });
  function scheduleColorClashBotTurnIfNeeded(roomId) {
    const existing = colorClashBotTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      colorClashBotTimers.delete(roomId);
    }
    const existingTurn = colorClashTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      colorClashTurnTimers.delete(roomId);
    }
    const room = colorClashRooms.get(roomId);
    if (!room || room.gameState !== "PLAYING") {
      if (room) room.turnDeadline = null;
      return;
    }
    const activePlayer = room.awaitingInitialColorFrom ? room.players.find((p) => p.id === room.awaitingInitialColorFrom) : room.players[room.currentTurn];
    if (!activePlayer) {
      room.turnDeadline = null;
      return;
    }
    if (!activePlayer.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.currentTurn;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1e3;
        const turnTimer = setTimeout(() => {
          colorClashTurnTimers.delete(roomId);
          const curr = colorClashRooms.get(roomId);
          if (!curr || curr.gameState !== "PLAYING") return;
          const currActive = curr.awaitingInitialColorFrom ? curr.players.find((p) => p.id === curr.awaitingInitialColorFrom) : curr.players[curr.currentTurn];
          if (!currActive || currActive.isBot || currActive.id !== expectedPlayerId) return;
          if (!curr.awaitingInitialColorFrom && curr.currentTurn !== expectedTurn) return;
          const updated = applyColorClashTimeoutTurn(curr);
          colorClashRooms.set(roomId, updated);
          scheduleColorClashBotTurnIfNeeded(roomId);
          io.to(`cc_${roomId}`).emit("cc:state", getClientColorClashState(updated));
        }, limitSec * 1e3);
        colorClashTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }
    room.turnDeadline = null;
    if (room.awaitingInitialColorFrom) return;
    const timer = setTimeout(() => {
      const currentRoom = colorClashRooms.get(roomId);
      if (!currentRoom || currentRoom.gameState !== "PLAYING" || currentRoom.awaitingInitialColorFrom) {
        return;
      }
      const bot = currentRoom.players[currentRoom.currentTurn];
      if (!bot || !bot.isBot) return;
      const updated = computeSmartBotTurn(currentRoom);
      colorClashRooms.set(roomId, updated);
      scheduleColorClashBotTurnIfNeeded(roomId);
      io.to(`cc_${roomId}`).emit("cc:state", getClientColorClashState(updated));
    }, 3200);
    colorClashBotTimers.set(roomId, timer);
  }
  function handleColorClashLeave(socketId, roomId, playerId) {
    const room = colorClashRooms.get(roomId);
    if (!room) return;
    socketColorClashMap.delete(socketId);
    if (room.gameState === "PLAYING") {
      const p = room.players.find((pl) => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        (pl) => pl.id !== playerId && !pl.isBot && pl.connected
      );
      if (p && anyOtherHuman) {
        p.isBot = true;
        p.connected = false;
        if (!p.name.includes("(Bot)")) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.lastActionText = `\u{1F916} ${p.name} took over and is playing the rest of the match!`;
        room.lastEventBanner = {
          id: `bot_takeover_${Date.now()}`,
          text: `\u{1F916} AI BOT TOOK OVER FOR ${p.name.toUpperCase()}!`,
          type: "clash"
        };
        if (room.hostId === playerId) {
          const nextHuman = room.players.find((pl) => !pl.isBot && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        if (room.awaitingInitialColorFrom === playerId) {
          const updated = applyInitialWildColor(room, playerId, "red");
          colorClashRooms.set(roomId, updated);
          io.to(`cc_${roomId}`).emit("cc:state", getClientColorClashState(updated));
          scheduleColorClashBotTurnIfNeeded(roomId);
          return;
        }
        io.to(`cc_${roomId}`).emit("cc:state", getClientColorClashState(room));
        scheduleColorClashBotTurnIfNeeded(roomId);
        return;
      }
    }
    room.players = room.players.filter((p) => p.id !== playerId);
    const humanRemaining = room.players.some((p) => !p.isBot && p.connected);
    if (!humanRemaining || room.players.length === 0) {
      const t = colorClashBotTimers.get(roomId);
      if (t) clearTimeout(t);
      colorClashBotTimers.delete(roomId);
      const tt = colorClashTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      colorClashTurnTimers.delete(roomId);
      colorClashRooms.delete(roomId);
    } else {
      if (room.hostId === playerId) {
        const nextHost = room.players.find((p) => !p.isBot) || room.players[0];
        room.hostId = nextHost.id;
      }
      if (room.currentTurn >= room.players.length) {
        room.currentTurn = 0;
      }
      io.to(`cc_${roomId}`).emit("cc:state", getClientColorClashState(room));
    }
    io.emit("cc:rooms_list", getPublicColorClashRoomSummaries());
    broadcastWifiRooms(io);
  }
  function broadcastDonkeyRoomState(room) {
    for (const p of room.players) {
      if (!p.isBot && p.connected && p.socketId) {
        const clientPayload = getClientDonkeyStateForPlayer(room, p.id);
        io.to(p.socketId).emit("donkey:state", clientPayload);
        io.to(p.socketId).emit("donkey:room_state", clientPayload);
      }
    }
  }
  function scheduleDonkeyBotTurnIfNeeded(roomId) {
    const existing = donkeyBotTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      donkeyBotTimers.delete(roomId);
    }
    const existingTurn = donkeyTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      donkeyTurnTimers.delete(roomId);
    }
    const room = donkeyRooms.get(roomId);
    if (!room || room.gameState !== "PLAYING") {
      if (room) room.turnDeadline = null;
      return;
    }
    const activePlayer = room.players[room.currentTurnIndex];
    if (!activePlayer || activePlayer.isSafe) {
      room.turnDeadline = null;
      return;
    }
    if (!activePlayer.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.currentTurnIndex;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1e3;
        const turnTimer = setTimeout(() => {
          donkeyTurnTimers.delete(roomId);
          const curr = donkeyRooms.get(roomId);
          if (!curr || curr.gameState !== "PLAYING") return;
          const p = curr.players[curr.currentTurnIndex];
          if (!p || p.isBot || p.isSafe || curr.currentTurnIndex !== expectedTurn || p.id !== expectedPlayerId) return;
          const chosenCard = chooseDonkeyBotCard(curr, p);
          if (!chosenCard) return;
          const res = applyDonkeyPlayCard(curr, p.id, chosenCard.id);
          if (!res.error) {
            res.nextState.lastEventBanner = `\u23F1 ${p.name} ran out of time \u2014 Auto-played ${chosenCard.label}!`;
            donkeyRooms.set(roomId, res.nextState);
            scheduleDonkeyBotTurnIfNeeded(roomId);
            broadcastDonkeyRoomState(res.nextState);
          }
        }, limitSec * 1e3);
        donkeyTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }
    room.turnDeadline = null;
    const justFinishedTrick = room.currentTrick.length === 0 && room.lastCompletedTrick !== null;
    const isCuttingResult = justFinishedTrick && room.lastCompletedTrick?.outcome === "THULLA_PICKUP";
    const turnDelayMs = isCuttingResult ? 5200 : justFinishedTrick ? 3800 : 3400;
    const timer = setTimeout(() => {
      const currentRoom = donkeyRooms.get(roomId);
      if (!currentRoom || currentRoom.gameState !== "PLAYING") return;
      const bot = currentRoom.players[currentRoom.currentTurnIndex];
      if (!bot || !bot.isBot || bot.isSafe) return;
      const chosenCard = chooseDonkeyBotCard(currentRoom, bot);
      if (!chosenCard) return;
      const res = applyDonkeyPlayCard(currentRoom, bot.id, chosenCard.id);
      donkeyRooms.set(roomId, res.nextState);
      scheduleDonkeyBotTurnIfNeeded(roomId);
      broadcastDonkeyRoomState(res.nextState);
    }, turnDelayMs);
    donkeyBotTimers.set(roomId, timer);
  }
  function handleDonkeyLeave(socketId, roomId, playerId) {
    const room = donkeyRooms.get(roomId);
    if (!room) return;
    socketDonkeyMap.delete(socketId);
    if (room.gameState === "PLAYING") {
      const p = room.players.find((pl) => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        (pl) => pl.id !== playerId && !pl.isBot && pl.connected
      );
      if (p && anyOtherHuman) {
        p.isBot = true;
        p.botDifficulty = "medium";
        p.connected = false;
        if (!p.name.includes("(Bot)")) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.lastEventBanner = `${p.name} left and was replaced by a Medium AI Bot.`;
        if (room.hostId === playerId) {
          const nextHuman = room.players.find((pl) => !pl.isBot && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        broadcastDonkeyRoomState(room);
        scheduleDonkeyBotTurnIfNeeded(roomId);
        return;
      }
    }
    room.players = room.players.filter((p) => p.id !== playerId);
    const humanRemaining = room.players.some((p) => !p.isBot && p.connected);
    if (!humanRemaining || room.players.length === 0) {
      const t = donkeyBotTimers.get(roomId);
      if (t) clearTimeout(t);
      donkeyBotTimers.delete(roomId);
      const tt = donkeyTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      donkeyTurnTimers.delete(roomId);
      donkeyRooms.delete(roomId);
    } else {
      if (room.hostId === playerId) {
        const nextHost = room.players.find((p) => !p.isBot) || room.players[0];
        room.hostId = nextHost.id;
      }
      broadcastDonkeyRoomState(room);
    }
    io.emit("donkey:rooms_list", getPublicDonkeyRoomSummaries());
  }
  function scheduleStayAliveBotTurnIfNeeded(roomId) {
    const existingTimer = stayAliveBotTimers.get(roomId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      stayAliveBotTimers.delete(roomId);
    }
    const existingTurn = stayAliveTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      stayAliveTurnTimers.delete(roomId);
    }
    const room = stayAliveRooms.get(roomId);
    if (!room || room.status !== "PLAYING") {
      if (room) room.turnDeadline = null;
      return;
    }
    const activePlayer = room.players[room.activePlayerIndex];
    if (!activePlayer || activePlayer.eliminated) {
      room.turnDeadline = null;
      return;
    }
    if (!activePlayer.isBot) {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.activePlayerIndex;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1e3;
        const turnTimer = setTimeout(() => {
          stayAliveTurnTimers.delete(roomId);
          const curr = stayAliveRooms.get(roomId);
          if (!curr || curr.status !== "PLAYING") return;
          const p = curr.players[curr.activePlayerIndex];
          if (!p || p.isBot || p.eliminated || curr.activePlayerIndex !== expectedTurn || p.id !== expectedPlayerId) return;
          const decision = chooseBotAction(p, curr.runningTotal, {
            difficulty: curr.botDifficulty || "medium",
            players: curr.players,
            activePlayerIndex: curr.activePlayerIndex,
            direction: curr.direction,
            variant: curr.variant,
            discardPile: curr.discardPile,
            teamLives: curr.teamLives
          });
          const updated = decision.action === "play" ? applyPlayCard(curr, p.id, decision.card.id) : applyPlayerBust(curr, p.id);
          updated.chat = curr.chat || [];
          updated.turnTimeLimit = curr.turnTimeLimit ?? 0;
          updated.actionLog = [
            `\u23F1 ${p.name} ran out of time \u2014 Auto-${decision.action === "play" ? `played ${decision.card.label}` : "busted"}!`,
            ...updated.actionLog
          ];
          stayAliveRooms.set(roomId, updated);
          scheduleStayAliveBotTurnIfNeeded(roomId);
          io.to(`fa_${roomId}`).emit("fa:state", getClientStayAliveState(updated));
        }, limitSec * 1e3);
        stayAliveTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }
    room.turnDeadline = null;
    const timer = setTimeout(() => {
      const currentRoom = stayAliveRooms.get(roomId);
      if (!currentRoom || currentRoom.status !== "PLAYING") return;
      const bot = currentRoom.players[currentRoom.activePlayerIndex];
      if (!bot || !bot.isBot || bot.eliminated) return;
      const decision = chooseBotAction(bot, currentRoom.runningTotal, {
        difficulty: bot.botDifficulty || currentRoom.botDifficulty || "medium",
        players: currentRoom.players,
        activePlayerIndex: currentRoom.activePlayerIndex,
        direction: currentRoom.direction,
        variant: currentRoom.variant,
        discardPile: currentRoom.discardPile,
        teamLives: currentRoom.teamLives
      });
      let updated;
      if (decision.action === "play") {
        updated = applyPlayCard(currentRoom, bot.id, decision.card.id);
      } else {
        updated = applyPlayerBust(currentRoom, bot.id);
      }
      updated.chat = currentRoom.chat || [];
      updated.turnTimeLimit = currentRoom.turnTimeLimit ?? 0;
      stayAliveRooms.set(roomId, updated);
      scheduleStayAliveBotTurnIfNeeded(roomId);
      io.to(`fa_${roomId}`).emit("fa:state", getClientStayAliveState(updated));
    }, 4200);
    stayAliveBotTimers.set(roomId, timer);
  }
  function handleStayAliveLeave(socketId, roomId, playerId) {
    const room = stayAliveRooms.get(roomId);
    if (!room) return;
    socketStayAliveMap.delete(socketId);
    if (room.status === "PLAYING") {
      const p = room.players.find((pl) => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        (pl) => pl.id !== playerId && !pl.isBot && pl.connected
      );
      if (p && anyOtherHuman) {
        p.isBot = true;
        p.botDifficulty = room.botDifficulty || "medium";
        p.connected = false;
        if (!p.name.includes("(Bot)")) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.actionLog = [
          `\u{1F916} ${p.name} took over and will play the rest of the match!`,
          ...room.actionLog
        ];
        if (room.hostId === playerId) {
          const nextHuman = room.players.find((pl) => !pl.isBot && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        io.to(`fa_${roomId}`).emit("fa:state", getClientStayAliveState(room));
        scheduleStayAliveBotTurnIfNeeded(roomId);
        return;
      }
    }
    room.players = room.players.filter((p) => p.id !== playerId);
    const humanRemaining = room.players.some((p) => !p.isBot && p.connected);
    if (!humanRemaining || room.players.length === 0) {
      const t = stayAliveBotTimers.get(roomId);
      if (t) clearTimeout(t);
      stayAliveBotTimers.delete(roomId);
      const tt = stayAliveTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      stayAliveTurnTimers.delete(roomId);
      stayAliveRooms.delete(roomId);
      broadcastWifiRooms(io);
      return;
    }
    if (room.hostId === playerId) {
      const nextHost = room.players.find((p) => !p.isBot) || room.players[0];
      room.hostId = nextHost.id;
    }
    if (room.activePlayerIndex >= room.players.length) {
      room.activePlayerIndex = 0;
    }
    io.to(`fa_${roomId}`).emit("fa:state", getClientStayAliveState(room));
    broadcastWifiRooms(io);
  }
  function startMatchInRoom(room) {
    const newDeck = createDeck();
    const isTeamMode = Boolean(room.isTeamMode);
    const targetPlayerCount = isTeamMode ? 4 : Math.max(2, room.maxPlayers || 4);
    const ffaColors = ["blue", "red", "green", "amber"];
    const botNames = ["Captain Zap", "Blaze Viper", "Lady Nova", "King of Spades"];
    while (room.players.length < targetPlayerCount) {
      const idx = room.players.length;
      const usedNames = new Set(room.players.map((p) => p.name));
      const botName = botNames.find((n) => !usedNames.has(n)) || `AI Hero ${idx + 1}`;
      room.players.push({
        id: `seq_bot_${idx + 1}_${Date.now()}`,
        name: botName,
        type: "ai",
        color: isTeamMode ? idx % 2 === 0 ? "blue" : "red" : ffaColors[idx % 4],
        teamId: isTeamMode ? idx % 2 === 0 ? "TEAM_1" : "TEAM_2" : void 0,
        teamName: isTeamMode ? idx % 2 === 0 ? "Blue Team" : "Red Team" : void 0,
        hand: [],
        rowsCompleted: 0,
        avatar: "royal",
        title: isTeamMode ? HERO_TITLES[idx % HERO_TITLES.length] : `AI Opponent ${idx}`,
        connected: true
      });
    }
    const handSize = targetPlayerCount === 2 ? 7 : 6;
    room.targetRows = isTeamMode || targetPlayerCount === 2 ? 2 : 1;
    room.board = initializeBoard();
    room.discardPile = [];
    room.latestMove = null;
    room.latestMoveRecord = null;
    room.winner = null;
    room.activePlayerIndex = 0;
    room.status = "PLAYING";
    room.players.forEach((p, idx) => {
      p.color = isTeamMode ? idx % 2 === 0 ? "blue" : "red" : ffaColors[idx % 4];
      p.teamId = isTeamMode ? idx % 2 === 0 ? "TEAM_1" : "TEAM_2" : void 0;
      p.teamName = isTeamMode ? idx % 2 === 0 ? "Blue Team" : "Red Team" : void 0;
      p.hand = newDeck.splice(0, handSize);
      p.rowsCompleted = 0;
    });
    room.deck = newDeck;
    room.deckCount = newDeck.length;
    room.lastVfx = null;
  }
  function scheduleFiveInARowBotTurnIfNeeded(roomId) {
    const existing = fiveInARowBotTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      fiveInARowBotTimers.delete(roomId);
    }
    const existingTurn = fiveInARowTurnTimers.get(roomId);
    if (existingTurn) {
      clearTimeout(existingTurn);
      fiveInARowTurnTimers.delete(roomId);
    }
    const room = rooms.get(roomId);
    if (!room || room.status !== "PLAYING") {
      if (room) room.turnDeadline = null;
      return;
    }
    const activePlayer = room.players[room.activePlayerIndex];
    if (!activePlayer) {
      room.turnDeadline = null;
      return;
    }
    if (activePlayer.type !== "ai") {
      const limitSec = room.turnTimeLimit || 0;
      if (limitSec > 0) {
        const expectedTurn = room.activePlayerIndex;
        const expectedPlayerId = activePlayer.id;
        room.turnDeadline = Date.now() + limitSec * 1e3;
        const turnTimer = setTimeout(() => {
          fiveInARowTurnTimers.delete(roomId);
          const curr = rooms.get(roomId);
          if (!curr || curr.status !== "PLAYING") return;
          const p = curr.players[curr.activePlayerIndex];
          if (!p || p.type === "ai" || curr.activePlayerIndex !== expectedTurn || p.id !== expectedPlayerId) return;
          const decision = computeAIMove(p, curr.board, curr.players, "hero");
          if (decision.type === "discard_dead") {
            const deadCard = decision.card;
            curr.discardPile.push(deadCard);
            if (curr.deck.length === 0 && curr.discardPile.length > 0) {
              curr.deck = [...curr.discardPile];
              curr.discardPile = [];
            }
            const replacement = curr.deck.shift() || null;
            p.hand = p.hand.filter((c) => c.id !== deadCard.id);
            if (replacement) p.hand.push(replacement);
            curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
            curr.latestMoveRecord = {
              player: { ...p, hand: [] },
              card: deadCard,
              targetRow: -1,
              targetCol: -1,
              action: "discard_dead",
              description: `\u23F1 ${p.name} timed out \u2014 Swapped dead card ${deadCard.label}`,
              timestamp: Date.now()
            };
            curr.lastVfx = {
              id: `vfx-${Date.now()}`,
              text: `\u23F1 ${p.name.toUpperCase()} TIMED OUT!`,
              subtitle: `Auto-swapped dead card ${deadCard.label}`,
              type: "slam"
            };
            scheduleFiveInARowBotTurnIfNeeded(roomId);
            io.to(roomId).emit("room:state", getClientRoomState(curr));
            return;
          }
          if (decision.targetRow !== void 0 && decision.targetCol !== void 0 && decision.action) {
            const cardToPlay = decision.card;
            const targetCell = curr.board[decision.targetRow][decision.targetCol];
            const removedChipColor = decision.action === "remove" ? targetCell.chip : null;
            const boardCardLabel = targetCell.card?.label || targetCell.code;
            const coordLabel = `Row ${decision.targetRow + 1}, Col ${decision.targetCol + 1}`;
            if (decision.action === "place") {
              targetCell.chip = p.color;
            } else if (decision.action === "remove") {
              targetCell.chip = null;
              targetCell.lockedInRow = false;
              targetCell.rowId = null;
            }
            curr.latestMove = {
              row: decision.targetRow,
              col: decision.targetCol,
              playerColor: p.color,
              action: decision.action,
              removedChipColor,
              boardCardLabel,
              coordLabel
            };
            curr.latestMoveRecord = {
              player: { ...p, hand: [] },
              card: cardToPlay,
              targetRow: decision.targetRow,
              targetCol: decision.targetCol,
              action: decision.action,
              removedChipColor,
              boardCardLabel,
              coordLabel,
              description: `\u23F1 ${p.name} ran out of time \u2014 Auto-played ${cardToPlay.label} (${coordLabel})`,
              timestamp: Date.now()
            };
            curr.discardPile.push(cardToPlay);
            if (curr.deck.length === 0 && curr.discardPile.length > 0) {
              curr.deck = [...curr.discardPile];
              curr.discardPile = [];
            }
            const drawnCard = curr.deck.shift() || null;
            p.hand = p.hand.filter((c) => c.id !== cardToPlay.id);
            if (drawnCard) p.hand.push(drawnCard);
            const { completedRows, updatedBoard } = detectFiveInARows(curr.board);
            curr.board = updatedBoard;
            curr.players.forEach((pl) => {
              pl.rowsCompleted = completedRows.filter((s) => s.color === pl.color).length;
            });
            if (p.rowsCompleted >= curr.targetRows) {
              curr.status = "GAME_OVER";
              curr.winner = p;
              curr.lastVfx = {
                id: `vfx-${Date.now()}`,
                text: `${p.name.toUpperCase()} WINS!`,
                type: "victory"
              };
            } else {
              curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
              curr.lastVfx = {
                id: `vfx-${Date.now()}`,
                text: `\u23F1 ${p.name.toUpperCase()} TIMED OUT!`,
                subtitle: `Auto-played ${cardToPlay.label}`,
                type: "slam"
              };
            }
            scheduleFiveInARowBotTurnIfNeeded(roomId);
            io.to(roomId).emit("room:state", getClientRoomState(curr));
          } else {
            curr.activePlayerIndex = (curr.activePlayerIndex + 1) % curr.players.length;
            scheduleFiveInARowBotTurnIfNeeded(roomId);
            io.to(roomId).emit("room:state", getClientRoomState(curr));
          }
        }, limitSec * 1e3);
        fiveInARowTurnTimers.set(roomId, turnTimer);
      } else {
        room.turnDeadline = null;
      }
      return;
    }
    room.turnDeadline = null;
    const timer = setTimeout(() => {
      const currentRoom = rooms.get(roomId);
      if (!currentRoom || currentRoom.status !== "PLAYING") return;
      const bot = currentRoom.players[currentRoom.activePlayerIndex];
      if (!bot || bot.type !== "ai") return;
      const decision = computeAIMove(bot, currentRoom.board, currentRoom.players, "hero");
      if (decision.type === "discard_dead") {
        const deadCard = decision.card;
        currentRoom.discardPile.push(deadCard);
        if (currentRoom.deck.length === 0 && currentRoom.discardPile.length > 0) {
          currentRoom.deck = [...currentRoom.discardPile];
          currentRoom.discardPile = [];
        }
        const replacement = currentRoom.deck.shift() || null;
        bot.hand = bot.hand.filter((c) => c.id !== deadCard.id);
        if (replacement) bot.hand.push(replacement);
        currentRoom.latestMoveRecord = {
          player: { ...bot, hand: [] },
          card: deadCard,
          targetRow: -1,
          targetCol: -1,
          action: "place",
          description: `${bot.name} swapped dead card ${deadCard.label}`,
          timestamp: Date.now()
        };
        currentRoom.lastVfx = {
          id: `vfx-${Date.now()}`,
          text: `${bot.name.toUpperCase()}: DEAD CARD SWAPPED!`,
          type: "slam"
        };
        io.to(roomId).emit("room:state", getClientRoomState(currentRoom));
        scheduleFiveInARowBotTurnIfNeeded(roomId);
        return;
      }
      if (decision.targetRow !== void 0 && decision.targetCol !== void 0 && decision.action) {
        const cardToPlay = decision.card;
        const targetCell = currentRoom.board[decision.targetRow][decision.targetCol];
        let vfxPayload = null;
        const removedChipColor = decision.action === "remove" ? targetCell.chip : null;
        const boardCardLabel = targetCell.card?.label || targetCell.code;
        const coordLabel = `Row ${decision.targetRow + 1}, Col ${decision.targetCol + 1}`;
        if (decision.action === "place") {
          targetCell.chip = bot.color;
          if (cardToPlay.jackType === "TWO_EYED") {
            vfxPayload = {
              id: `vfx-${Date.now()}`,
              text: `${bot.name.toUpperCase()}: TWO-EYED JACK PLACED!`,
              subtitle: `Placed on [${boardCardLabel}] at ${coordLabel}!`,
              type: "wild"
            };
          }
        } else if (decision.action === "remove") {
          targetCell.chip = null;
          targetCell.lockedInRow = false;
          targetCell.rowId = null;
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `\u{1F441}\uFE0F CHIP REMOVED: [${boardCardLabel}]!`,
            subtitle: `${bot.name} removed ${(removedChipColor || "opponent").toUpperCase()} chip from [${boardCardLabel}] at ${coordLabel} with One-Eyed Jack (${cardToPlay.label})!`,
            type: "clash"
          };
        }
        currentRoom.latestMove = {
          row: decision.targetRow,
          col: decision.targetCol,
          playerColor: bot.color,
          action: decision.action,
          removedChipColor,
          boardCardLabel,
          coordLabel
        };
        currentRoom.latestMoveRecord = {
          player: { ...bot, hand: [] },
          card: cardToPlay,
          targetRow: decision.targetRow,
          targetCol: decision.targetCol,
          action: decision.action,
          removedChipColor,
          boardCardLabel,
          coordLabel,
          description: decision.action === "remove" ? `\u{1F441}\uFE0F ${bot.name} REMOVED ${(removedChipColor || "opponent").toUpperCase()} chip from [${boardCardLabel}] (${coordLabel}) with One-Eyed Jack (${cardToPlay.label})!` : cardToPlay.jackType === "TWO_EYED" ? `${bot.name} placed Wild Two-Eyed Jack (${cardToPlay.label}) on [${boardCardLabel}] (${coordLabel})` : `${bot.name} played ${cardToPlay.label} (${coordLabel})`,
          timestamp: Date.now()
        };
        currentRoom.discardPile.push(cardToPlay);
        if (currentRoom.deck.length === 0 && currentRoom.discardPile.length > 0) {
          currentRoom.deck = [...currentRoom.discardPile];
          currentRoom.discardPile = [];
        }
        const drawnCard = currentRoom.deck.shift() || null;
        bot.hand = bot.hand.filter((c) => c.id !== cardToPlay.id);
        if (drawnCard) bot.hand.push(drawnCard);
        const { completedRows, updatedBoard } = detectFiveInARows(currentRoom.board);
        currentRoom.board = updatedBoard;
        const prevSeqCount = bot.rowsCompleted;
        currentRoom.players.forEach((p) => {
          p.rowsCompleted = completedRows.filter((s) => s.color === p.color).length;
        });
        if (bot.rowsCompleted > prevSeqCount) {
          const teamLabel = bot.color === "blue" ? "BLUE TEAM" : "RED TEAM";
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${teamLabel} (${bot.name.toUpperCase()}): 5-IN-A-ROW ${bot.rowsCompleted}/${currentRoom.targetRows} COMPLETED!`,
            type: "row5"
          };
        }
        if (bot.rowsCompleted >= currentRoom.targetRows) {
          currentRoom.status = "GAME_OVER";
          currentRoom.winner = bot;
          const teamTitle = bot.color === "blue" ? "BLUE TEAM (TEAM 1)" : "RED TEAM (TEAM 2)";
          vfxPayload = {
            id: `vfx-${Date.now()}`,
            text: `${teamTitle} WINS!`,
            type: "victory"
          };
        } else {
          currentRoom.activePlayerIndex = (currentRoom.activePlayerIndex + 1) % currentRoom.players.length;
        }
        currentRoom.lastVfx = vfxPayload;
        scheduleFiveInARowBotTurnIfNeeded(roomId);
        io.to(roomId).emit("room:state", getClientRoomState(currentRoom));
      }
    }, 2600);
    fiveInARowBotTimers.set(roomId, timer);
  }
  function handlePlayerLeave(socketId, roomId, playerId) {
    const room = rooms.get(roomId);
    if (!room) return;
    socketRoomMap.delete(socketId);
    if (room.status === "PLAYING") {
      const p = room.players.find((pl) => pl.id === playerId);
      const anyOtherHuman = room.players.some(
        (pl) => pl.id !== playerId && pl.type === "human" && pl.connected
      );
      if (p && anyOtherHuman) {
        p.type = "ai";
        p.connected = false;
        if (!p.name.includes("(Bot)")) {
          p.name = `${p.name.slice(0, 12)} (Bot)`;
        }
        room.chat.push({
          id: `sys-${Date.now()}`,
          senderId: "system",
          senderName: "Clash Arena",
          senderColor: p.color,
          text: `\u{1F916} ${p.name} took over and will play the rest of the match!`,
          timestamp: Date.now()
        });
        if (room.hostId === playerId) {
          const nextHuman = room.players.find((pl) => pl.type === "human" && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        io.to(roomId).emit("room:state", getClientRoomState(room));
        scheduleFiveInARowBotTurnIfNeeded(roomId);
        return;
      }
    }
    room.players = room.players.filter((p) => p.id !== playerId);
    const hasHuman = room.players.some((p) => p.type === "human" && p.connected);
    if (!hasHuman || room.players.length === 0) {
      const t = fiveInARowBotTimers.get(roomId);
      if (t) clearTimeout(t);
      fiveInARowBotTimers.delete(roomId);
      const tt = fiveInARowTurnTimers.get(roomId);
      if (tt) clearTimeout(tt);
      fiveInARowTurnTimers.delete(roomId);
      rooms.delete(roomId);
    } else {
      if (room.hostId === playerId) {
        const nextHost = room.players.find((p) => p.type === "human") || room.players[0];
        room.hostId = nextHost.id;
      }
      if (room.activePlayerIndex >= room.players.length) {
        room.activePlayerIndex = 0;
      }
      io.to(roomId).emit("room:state", getClientRoomState(room));
    }
    io.emit("lobby:rooms_list", getPublicRoomSummaries());
    broadcastWifiRooms(io);
  }

  app.use((req, res, next) => {
    if (req.path === "/" || req.path === "/index.html" || req.path.startsWith("/src/")) {
      delete req.headers["if-none-match"];
      delete req.headers["if-modified-since"];
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      const origSetHeader = res.setHeader.bind(res);
      res.setHeader = function(name, value) {
        const lower = name.toLowerCase();
        if (lower === "cache-control") {
          return origSetHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
        }
        if (lower === "etag") {
          return res;
        }
        return origSetHeader(name, value);
      };
    }
    next();
  });
  app.use("/assets", express.static(path.join(projectRoot, "dist", "assets")));
  const isProd = process.env.NODE_ENV !== "development" && fs.existsSync(path.join(projectRoot, "dist", "index.html"));
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(projectRoot, "dist");
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
          }
        }
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  const PORT = Number(process.env.PORT) || 3e3;
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`4-in-1 Card Game Arcade server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
