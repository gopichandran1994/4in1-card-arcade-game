import {
  StayAliveBombCheckItem,
  StayAliveBotDifficulty,
  StayAliveCard,
  StayAlivePlayer,
  StayAliveRoomState,
  StayAliveVariant,
  StayAliveVfxEvent,
} from '../types/stayAlive.js';
import {
  BOT_HERO_NAMES,
  PLAYER_COLORS,
  createStayAliveDeck,
  evaluateWinner,
  getNextActivePlayerIndex,
  isCardSafeToPlay,
} from './stayAliveEngine.js';

export interface StayAliveFullState extends StayAliveRoomState {
  deck: StayAliveCard[];
  discardPile: StayAliveCard[];
}

function makeVfx(
  title: string,
  type: StayAliveVfxEvent['type'],
  subtitle?: string
): StayAliveVfxEvent {
  return {
    id: `fa_vfx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    subtitle,
    type,
  };
}

function appendLog(state: StayAliveFullState, entry: string) {
  state.actionLog = [entry, ...state.actionLog].slice(0, 25);
}

function drawFromDeck(state: StayAliveFullState): StayAliveCard | null {
  if (state.deck.length === 0 && state.discardPile.length > 1) {
    const top = state.discardPile.pop()!;
    state.deck = [...state.discardPile];
    state.discardPile = [top];
    // Shuffle recycled discard pile
    for (let i = state.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [state.deck[i], state.deck[j]] = [state.deck[j], state.deck[i]];
    }
  }
  const card = state.deck.shift() || null;
  state.deckCount = state.deck.length;
  return card;
}

/**
 * Deducts 1 shared ALIVE life directly from a team in 2vs2 mode and syncs team members.
 */
export function deductTeamLife(state: StayAliveFullState, team: 'ALPHA' | 'OMEGA', count = 1) {
  state.teamLives[team] = Math.max(0, state.teamLives[team] - count);
  state.players.forEach(p => {
    if ((p.team || 'ALPHA') === team) {
      p.lives = state.teamLives[team];
      if (p.lives <= 0) {
        p.eliminated = true;
      }
    }
  });
}

/**
 * Deducts 1 ALIVE life from a player (or from their shared Team pool in 'team' variant).
 */
export function deductLife(state: StayAliveFullState, player: StayAlivePlayer) {
  if (state.variant === 'team') {
    const team = player.team || 'ALPHA';
    deductTeamLife(state, team, 1);
  } else {
    player.lives = Math.max(0, player.lives - 1);
    if (player.lives <= 0) {
      player.eliminated = true;
    }
  }
}

/**
 * Enforces strict 4-player alternating seating for 2vs2 Team Mode:
 * Seat 0 (Bottom): Team 1 Player A (User / Host) -> team 'ALPHA'
 * Seat 1 (Left):   Team 2 Player A (Opponent 1)  -> team 'OMEGA'
 * Seat 2 (Top):    Team 1 Player B (Teammate)    -> team 'ALPHA'
 * Seat 3 (Right):  Team 2 Player B (Opponent 2)  -> team 'OMEGA'
 */
function arrangePlayersForVariant(
  players: StayAlivePlayer[],
  variant: StayAliveVariant,
  botDifficulty: StayAliveBotDifficulty
): StayAlivePlayer[] {
  if (variant !== 'team') {
    return players.map((p, idx) => ({
      ...p,
      botDifficulty: p.botDifficulty || botDifficulty,
      avatarColor: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      team: idx % 2 === 0 ? 'ALPHA' : 'OMEGA',
    }));
  }

  // In 2vs2 Team mode, ensure exactly 4 players arranged in strict alternating teams:
  // Seat 0: ALPHA, Seat 1: OMEGA, Seat 2: ALPHA, Seat 3: OMEGA
  const pool = [...players].slice(0, 4);
  const usedNames = new Set(pool.map(p => p.name));

  while (pool.length < 4) {
    const idx = pool.length;
    const botName =
      BOT_HERO_NAMES.find(n => !usedNames.has(n)) || `Hero Bot ${idx + 1}`;
    usedNames.add(botName);
    pool.push({
      id: `team_bot_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
      name: botName,
      isBot: true,
      botDifficulty,
      lives: 5,
      hand: [],
      avatarColor: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      team: idx % 2 === 0 ? 'ALPHA' : 'OMEGA',
      eliminated: false,
      connected: true,
    });
  }

  // Separate into ALPHA and OMEGA candidates if already tagged, otherwise alternate by index
  const seatColors: StayAlivePlayer['avatarColor'][] = ['blue', 'red', 'cyan', 'amber'];
  return pool.map((p, idx) => {
    const team: 'ALPHA' | 'OMEGA' = idx % 2 === 0 ? 'ALPHA' : 'OMEGA';
    return {
      ...p,
      botDifficulty: p.botDifficulty || botDifficulty,
      avatarColor: seatColors[idx % 4],
      team,
    };
  });
}

/**
 * Initializes or starts a fresh match.
 */
export function startStayAliveMatch(
  roomId: string,
  hostId: string,
  players: StayAlivePlayer[],
  variant: StayAliveVariant,
  botDifficulty: StayAliveBotDifficulty = 'medium'
): StayAliveFullState {
  const deck = createStayAliveDeck();
  const arranged = arrangePlayersForVariant(players, variant, botDifficulty);

  const initializedPlayers: StayAlivePlayer[] = arranged.map(p => {
    const hand = deck.splice(0, 10);
    return {
      ...p,
      lives: 5,
      eliminated: false,
      hand,
    };
  });

  const isTeam = variant === 'team';

  return {
    roomId,
    hostId,
    status: 'PLAYING',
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
      isTeam
        ? `2vs2 Team Match Started! Team 1 (${initializedPlayers[0]?.name} & ${initializedPlayers[2]?.name}) vs Team 2 (${initializedPlayers[1]?.name} & ${initializedPlayers[3]?.name}) • 10 private cards each & 5 Shared A-L-I-V-E lives per team!`
        : `Round 1 started! Each player received 10 cards and 5 A-L-I-V-E lives.`,
    ],
    lastVfx: makeVfx(
      isTeam ? '2VS2 TEAM CLASH!' : 'DEAL IN!',
      'round',
      isTeam ? '5 Shared Team Lives • Keep Total ≤ 21!' : '5 Lives • Keep Total ≤ 21!'
    ),
    winner: null,
  };
}

/**
 * Starts the next round after someone depletes their hand (goes out).
 */
export function startNextRound(
  state: StayAliveFullState,
  roundWinner: StayAlivePlayer,
  customReason?: string
): StayAliveFullState {
  state.roundNumber += 1;
  state.runningTotal = 0;
  state.direction = 1;
  state.deck = createStayAliveDeck();
  state.discardPile = [];
  state.topDiscard = null;
  state.bombReport = null;

  state.players.forEach(p => {
    if (!p.eliminated && p.lives > 0) {
      p.hand = state.deck.splice(0, 10);
    } else {
      p.hand = [];
    }
  });
  state.deckCount = state.deck.length;

  // Round winner starts next round (or next alive player if somehow eliminated)
  const winnerIdx = state.players.findIndex(p => p.id === roundWinner.id);
  state.activePlayerIndex =
    winnerIdx >= 0 && !state.players[winnerIdx].eliminated
      ? winnerIdx
      : getNextActivePlayerIndex(state.players, 0, 1, 1);

  const isTeam = state.variant === 'team';
  const winnerTeamNum = (roundWinner.team || 'ALPHA') === 'ALPHA' ? '1' : '2';
  const opposingTeamNum = winnerTeamNum === '1' ? '2' : '1';

  const logMsg =
    customReason ||
    (isTeam
      ? `🔥 ${roundWinner.name} (Team ${winnerTeamNum}) shed their last card! Opposing Team ${opposingTeamNum} flipped 1 shared A-L-I-V-E card! Round ${state.roundNumber} dealt.`
      : `🔥 ${roundWinner.name} emptied their hand! All other players lost 1 ALIVE life! Round ${state.roundNumber} dealt.`);

  appendLog(state, logMsg);
  state.lastVfx = makeVfx(
    'ROUND WON!',
    'wham',
    isTeam
      ? `${roundWinner.name} (Team ${winnerTeamNum}) went out! Team ${opposingTeamNum} -1 Life! Round ${state.roundNumber}`
      : `${roundWinner.name} went out! Everyone else -1 Life! Round ${state.roundNumber}`
  );

  return state;
}

/**
 * Executes playing a card from the active player's hand.
 */
export function applyPlayCard(
  inputState: StayAliveFullState,
  playerId: string,
  cardId: string
): StayAliveFullState {
  const state: StayAliveFullState = structuredClone(inputState);
  if (state.status !== 'PLAYING') return state;

  const activePlayerIndex = state.activePlayerIndex;
  const activePlayer = state.players[activePlayerIndex];
  if (!activePlayer || activePlayer.id !== playerId) return state;

  const cardIdx = activePlayer.hand.findIndex(c => c.id === cardId);
  if (cardIdx === -1) return state;

  const card = activePlayer.hand[cardIdx];
  const previousTotal = state.runningTotal;
  state.bombReport = null;

  // Check if playing a number card pushes total over 21 (Going Over 21 rule)
  if (card.type === 'number' && !isCardSafeToPlay(card, state.runningTotal)) {
    activePlayer.hand.splice(cardIdx, 1);
    state.discardPile.push(card);
    state.topDiscard = card;

    // If this was the player's very last card, draw 1 replacement card so busting over 21
    // does not reward them with an empty-hand round win!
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
      timestamp: Date.now(),
    };

    return applyPlayerBustInternal(
      state,
      activePlayer,
      `pushed total to ${previousTotal + card.value} (>21) with ${card.value}`
    );
  }

  // Remove card from hand and place on discard pile
  activePlayer.hand.splice(cardIdx, 1);
  state.discardPile.push(card);
  state.topDiscard = card;

  let stepsToAdvance = 1;
  let reversedDirection = false;

  // Apply card effect
  switch (card.type) {
    case 'number': {
      state.runningTotal += card.value;
      appendLog(
        state,
        `${activePlayer.name} played Number ${card.value} → Total is now ${state.runningTotal}.`
      );
      if (state.runningTotal >= 19) {
        state.lastVfx = makeVfx(
          `TOTAL ${state.runningTotal}!`,
          'wild',
          'DANGER ZONE! Next player watch out!'
        );
      } else {
        state.lastVfx = null;
      }
      break;
    }

    case 'wild_0': {
      state.runningTotal = 0;
      appendLog(state, `${activePlayer.name} played [= 0]! Running Total reset to 0!`);
      state.lastVfx = makeVfx('RESET = 0!', 'wild', `${activePlayer.name} cooled the total to 0!`);
      break;
    }

    case 'wild_10': {
      state.runningTotal = 10;
      appendLog(state, `${activePlayer.name} played [= 10]! Running Total set to 10!`);
      state.lastVfx = makeVfx('TOTAL = 10!', 'wild', `${activePlayer.name} set the count to 10!`);
      break;
    }

    case 'wild_21': {
      state.runningTotal = 21;
      appendLog(state, `${activePlayer.name} slammed [= 21]! Running Total maxed at 21!`);
      state.lastVfx = makeVfx('MAX 21!', 'wild', `${activePlayer.name} pushed total to 21!`);
      break;
    }

    case 'wild_skip': {
      stepsToAdvance = 2;
      appendLog(state, `${activePlayer.name} played SKIP! Next player is skipped!`);
      state.lastVfx = makeVfx('SKIPPED!', 'wild', `${activePlayer.name} leaped over the next player!`);
      break;
    }

    case 'wild_reverse': {
      const activeCount = state.players.filter(p => !p.eliminated).length;
      state.direction = (state.direction * -1) as 1 | -1;
      reversedDirection = true;
      if (activeCount <= 2) {
        // In 2-player games, Reverse acts like Skip
        stepsToAdvance = 2;
      }
      appendLog(
        state,
        `${activePlayer.name} played REVERSE! Turn order flipped to ${
          state.direction === 1 ? 'Clockwise ↻' : 'Counter-Clockwise ↺'
        }!`
      );
      state.lastVfx = makeVfx(
        'REVERSE! ↺',
        'wild',
        `Turn direction flipped to ${state.direction === 1 ? 'Clockwise ↻' : 'Counter-Clockwise ↺'}!`
      );
      break;
    }

    case 'wild_pass': {
      appendLog(state, `${activePlayer.name} played PASS ME BY! Dodged the count safely!`);
      state.lastVfx = makeVfx('PASS ME BY!', 'wild', `${activePlayer.name} dodged the turn!`);
      break;
    }

    case 'wild_draw1':
    case 'wild_draw2': {
      const drawCount = card.type === 'wild_draw2' ? 2 : 1;
      state.players.forEach(p => {
        if (p.id !== activePlayer.id && !p.eliminated) {
          for (let i = 0; i < drawCount; i++) {
            const drawn = drawFromDeck(state);
            if (drawn) p.hand.push(drawn);
          }
        }
      });
      appendLog(
        state,
        `${activePlayer.name} played DRAW ${drawCount}! All other players drew +${drawCount} card${
          drawCount > 1 ? 's' : ''
        }!`
      );
      state.lastVfx = makeVfx(
        `DRAW +${drawCount}!`,
        'wham',
        `All other players forced to draw +${drawCount}!`
      );
      break;
    }

    case 'wild_redeal': {
      // Collect hands of all active players (only if activePlayer still has at least 1 card)
      if (activePlayer.hand.length > 0) {
        const pooledCards: StayAliveCard[] = [];
        const alivePlayers = state.players.filter(p => !p.eliminated);
        alivePlayers.forEach(p => {
          pooledCards.push(...p.hand);
          p.hand = [];
        });
        // Shuffle pooled cards
        for (let i = pooledCards.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pooledCards[i], pooledCards[j]] = [pooledCards[j], pooledCards[i]];
        }
        // Deal in active turn direction starting from the player after activePlayer
        let dealIdx = getNextActivePlayerIndex(
          state.players,
          state.activePlayerIndex,
          state.direction,
          1
        );
        while (pooledCards.length > 0) {
          const cardToDeal = pooledCards.pop()!;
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
        'RE-DEAL!',
        'round',
        'All hands shuffled together & Running Total = 0!'
      );
      break;
    }

    case 'wild_bomb': {
      state.runningTotal = 0;
      const bombedVictims: string[] = [];
      const defusedPlayers: string[] = [];
      const bombReport: StayAliveBombCheckItem[] = [];
      const teamLifeLosses: { ALPHA: number; OMEGA: number } = { ALPHA: 0, OMEGA: 0 };

      // Track sequentially around the table in active turn order!
      const totalPlayers = state.players.length;
      for (let offset = 1; offset < totalPlayers; offset++) {
        const checkIdx =
          (activePlayerIndex + offset * state.direction + totalPlayers * 4) % totalPlayers;
        const p = state.players[checkIdx];
        if (!p || p.id === activePlayer.id || p.eliminated) continue;

        const zeroIndex = p.hand.findIndex(c => c.type === 'number' && c.value === 0);
        if (zeroIndex !== -1) {
          const [discardedZero] = p.hand.splice(zeroIndex, 1);
          state.discardPile.push(discardedZero);
          defusedPlayers.push(p.name);
          bombReport.push({
            playerId: p.id,
            playerName: p.name,
            team: p.team,
            defused: true,
          });
        } else {
          const pTeam = p.team || 'ALPHA';
          teamLifeLosses[pTeam] += 1;
          deductLife(state, p);
          bombedVictims.push(
            state.variant === 'team'
              ? `${p.name} (Team ${pTeam === 'ALPHA' ? '1' : '2'})`
              : p.name
          );
          bombReport.push({
            playerId: p.id,
            playerName: p.name,
            team: p.team,
            defused: false,
          });
        }
      }

      state.bombReport = bombReport;

      let summary = '';
      if (bombedVictims.length > 0) {
        if (state.variant === 'team') {
          const lossParts: string[] = [];
          if (teamLifeLosses.ALPHA > 0) {
            lossParts.push(`Team 1 lost ${teamLifeLosses.ALPHA} life${teamLifeLosses.ALPHA > 1 ? 's' : ''}`);
          }
          if (teamLifeLosses.OMEGA > 0) {
            lossParts.push(`Team 2 lost ${teamLifeLosses.OMEGA} life${teamLifeLosses.OMEGA > 1 ? 's' : ''}`);
          }
          summary = `${bombedVictims.join(', ')} had no '0' → ${lossParts.join(' & ')}!`;
        } else {
          summary = `${bombedVictims.join(', ')} had no '0' and lost 1 ALIVE life!`;
        }
      } else {
        summary = `Everyone defused the Bomb with a '0' card!`;
      }

      appendLog(state, `💣 ${activePlayer.name} dropped a BOMB! ${summary} Total reset to 0.`);
      state.lastVfx = makeVfx('KABOOM!', 'kaboom', summary);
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
    timestamp: Date.now(),
  };

  // Check if any player or team was eliminated by a BOMB card
  let winCheck = evaluateWinner(state.players, state.variant, state.teamLives);
  if (winCheck) {
    state.status = 'GAME_OVER';
    state.winner = winCheck;
    state.lastVfx = makeVfx('VICTORY!', 'victory', `${winCheck.name} wins! ${winCheck.reason}`);
    appendLog(state, `🏆 ${winCheck.name} won the match! (${winCheck.reason})`);
    return state;
  }

  // Round Elimination (Shedding Cards):
  // Check if activePlayer emptied their hand, or if someone emptied their hand by discarding their last '0' on a BOMB
  const playerWhoWentOut =
    activePlayer.hand.length === 0
      ? activePlayer
      : state.players.find(p => !p.eliminated && p.hand.length === 0);

  if (playerWhoWentOut) {
    if (state.variant === 'team') {
      // 2vs2 Team Mode Rule: When any single player plays their last card to empty their hand,
      // the round ends immediately and the OPPOSING TEAM loses EXACTLY ONE shared life!
      const winningTeam = playerWhoWentOut.team || 'ALPHA';
      const opposingTeam: 'ALPHA' | 'OMEGA' = winningTeam === 'ALPHA' ? 'OMEGA' : 'ALPHA';
      deductTeamLife(state, opposingTeam, 1);
    } else {
      // Free-For-All Rule: All other active players flip 1 ALIVE card!
      state.players.forEach(p => {
        if (p.id !== playerWhoWentOut.id && !p.eliminated) {
          deductLife(state, p);
        }
      });
    }

    winCheck = evaluateWinner(state.players, state.variant, state.teamLives);
    if (winCheck) {
      state.status = 'GAME_OVER';
      state.winner = winCheck;
      state.lastVfx = makeVfx('VICTORY!', 'victory', `${winCheck.name} wins! ${winCheck.reason}`);
      appendLog(state, `🏆 ${winCheck.name} won the match! (${winCheck.reason})`);
      return state;
    }

    // Start new round with fresh 10-card hands
    return startNextRound(state, playerWhoWentOut);
  }

  // Advance turn to next active player
  state.activePlayerIndex = getNextActivePlayerIndex(
    state.players,
    state.activePlayerIndex,
    state.direction,
    stepsToAdvance
  );

  return state;
}

function applyPlayerBustInternal(
  state: StayAliveFullState,
  activePlayer: StayAlivePlayer,
  reasonDetail: string
): StayAliveFullState {
  deductLife(state, activePlayer);
  state.runningTotal = 0;

  const isTeam = state.variant === 'team';
  const teamNum = (activePlayer.team || 'ALPHA') === 'ALPHA' ? '1' : '2';
  const bubbleWord = Math.random() > 0.5 ? 'WHAM!' : 'OOF!';

  appendLog(
    state,
    isTeam
      ? `💥 ${activePlayer.name} (Team ${teamNum}) went over 21 (${reasonDetail})! Team ${teamNum} flipped 1 shared A-L-I-V-E card (${activePlayer.lives}/5 left). Total reset to 0!`
      : `💥 ${activePlayer.name} BUSTED (${reasonDetail})! Lost 1 ALIVE life (${activePlayer.lives}/5 left). Total reset to 0!`
  );
  state.lastVfx = makeVfx(
    bubbleWord,
    bubbleWord === 'WHAM!' ? 'wham' : 'oof',
    isTeam
      ? `${activePlayer.name} went over 21! Team ${teamNum} -1 Shared Life • Total = 0`
      : `${activePlayer.name} busted over 21 & lost 1 ALIVE life! Total = 0`
  );

  const winCheck = evaluateWinner(state.players, state.variant, state.teamLives);
  if (winCheck) {
    state.status = 'GAME_OVER';
    state.winner = winCheck;
    state.lastVfx = makeVfx('VICTORY!', 'victory', `${winCheck.name} wins! ${winCheck.reason}`);
    appendLog(state, `🏆 ${winCheck.name} won the match! (${winCheck.reason})`);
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

/**
 * Executes voluntary/forced BUST when a player cannot play any card <= 21.
 */
export function applyPlayerBust(
  inputState: StayAliveFullState,
  playerId: string
): StayAliveFullState {
  const state: StayAliveFullState = structuredClone(inputState);
  if (state.status !== 'PLAYING') return state;

  const activePlayerIndex = state.activePlayerIndex;
  const activePlayer = state.players[activePlayerIndex];
  if (!activePlayer || activePlayer.id !== playerId) return state;

  const previousTotal = state.runningTotal;

  // Always discard the player's highest card onto the discard pile when busting so everyone sees the card played
  let discardedBustCard: StayAliveCard | null = null;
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

    // If that was their final card in hand, draw 1 replacement card so busting doesn't trigger an empty-hand win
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
    timestamp: Date.now(),
  };

  return applyPlayerBustInternal(
    state,
    activePlayer,
    discardedBustCard
      ? `pushed total to ${previousTotal + discardedBustCard.value} (>21) with ${discardedBustCard.value}`
      : 'no playable card ≤ 21'
  );
}
