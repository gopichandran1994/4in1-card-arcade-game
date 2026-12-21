import { BoardCell, Card, ChipColor, Difficulty, Player } from '../types/game';
import { detectFiveInARows, getPlayableSpaces, isDeadCard } from './fiveInARowBoard';

export interface AIMoveDecision {
  type: 'move' | 'discard_dead';
  card: Card;
  targetRow?: number;
  targetCol?: number;
  action?: 'place' | 'remove';
  reasoning: string;
}

export function computeAIMove(
  aiPlayer: Player,
  board: BoardCell[][],
  allPlayers: Player[],
  difficulty: Difficulty
): AIMoveDecision {
  // 1. Check for any Dead Card in hand first
  for (const card of aiPlayer.hand) {
    if (isDeadCard(board, card)) {
      return {
        type: 'discard_dead',
        card,
        reasoning: `Discarding dead card ${card.label} to draw a fresh card!`,
      };
    }
  }

  // 2. Identify all candidate moves across all cards in hand
  interface ScoredCandidate {
    card: Card;
    row: number;
    col: number;
    action: 'place' | 'remove';
    score: number;
    reasoning: string;
  }

  const candidates: ScoredCandidate[] = [];

  const opponentColors = Array.from(
    new Set(
      allPlayers
        .filter(p => p.color !== aiPlayer.color)
        .map(p => p.color)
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
        reasoning: scoreData.reason,
      });
    }
  }

  if (candidates.length === 0) {
    // Fallback: discard first card if somehow no moves are possible
    return {
      type: 'discard_dead',
      card: aiPlayer.hand[0],
      reasoning: 'No valid spaces found, cycling card.',
    };
  }

  // Sort candidates by score descending
  candidates.sort((a, b) => b.score - a.score);

  // In Apprentice difficulty, occasionally pick from top 3 for fun human-beatable gameplay
  if (difficulty === 'apprentice' && candidates.length > 2) {
    const pickIdx = Math.random() < 0.6 ? 0 : Math.floor(Math.random() * Math.min(3, candidates.length));
    const chosen = candidates[pickIdx];
    return {
      type: 'move',
      card: chosen.card,
      targetRow: chosen.row,
      targetCol: chosen.col,
      action: chosen.action,
      reasoning: chosen.reasoning,
    };
  }

  // Hero & Grandmaster pick the highest scoring strategic move
  const best = candidates[0];
  return {
    type: 'move',
    card: best.card,
    targetRow: best.row,
    targetCol: best.col,
    action: best.action,
    reasoning: best.reasoning,
  };
}

function evaluateMove(
  board: BoardCell[][],
  card: Card,
  row: number,
  col: number,
  action: 'place' | 'remove',
  myColor: ChipColor,
  opponentColors: ChipColor[],
  difficulty: Difficulty
): { score: number; reason: string } {
  // If removing an opponent chip (1-Eyed Jack)
  if (action === 'remove') {
    const targetCell = board[row][col];
    const targetColor = targetCell.chip;
    if (!targetColor) return { score: 0, reason: 'Empty target' };

    // Does removing this chip break an opponent's 4-in-a-row or 3-in-a-row?
    const threatScore = countMaxConsecutive(board, row, col, targetColor);
    if (threatScore >= 4) {
      return { score: 9500, reason: `Clash! 1-Eyed Jack breaks opponent's 4-chip winning 5-in-a-row!` };
    }
    if (threatScore >= 3) {
      return { score: 4000, reason: `1-Eyed Jack breaks opponent's dangerous 3-chip line!` };
    }
    return { score: 1500 + threatScore * 200, reason: `1-Eyed Jack removes opponent chip at ${row + 1},${col + 1}` };
  }

  // Simulated placement
  // 1. Immediate Win Test: Does placing here complete a 5-in-a-row for me?
  const simulatedBoard = board.map(r => r.map(c => ({ ...c })));
  simulatedBoard[row][col].chip = myColor;

  const currentRows = detectFiveInARows(board).completedRows.filter(s => s.color === myColor).length;
  const newRows = detectFiveInARows(simulatedBoard).completedRows.filter(s => s.color === myColor).length;

  if (newRows > currentRows) {
    return { score: 20000, reason: `Winning 5-in-a-row completed!` };
  }

  // 2. Immediate Block Test: Would an opponent complete a 5-in-a-row if they played here?
  let highestOpponentThreat = 0;
  for (const oppColor of opponentColors) {
    const oppSimBoard = board.map(r => r.map(c => ({ ...c })));
    oppSimBoard[row][col].chip = oppColor;
    const oppCurrentSeq = detectFiveInARows(board).completedRows.filter(s => s.color === oppColor).length;
    const oppNewSeq = detectFiveInARows(oppSimBoard).completedRows.filter(s => s.color === oppColor).length;
    if (oppNewSeq > oppCurrentSeq) {
      highestOpponentThreat = Math.max(highestOpponentThreat, 12000);
    } else {
      const oppLine = countMaxConsecutive(board, row, col, oppColor);
      if (oppLine >= 4) {
        highestOpponentThreat = Math.max(highestOpponentThreat, 8000);
      } else if (oppLine >= 3) {
        highestOpponentThreat = Math.max(highestOpponentThreat, 1800);
      }
    }
  }

  if (highestOpponentThreat >= 8000 && difficulty !== 'apprentice') {
    return { score: highestOpponentThreat, reason: `Crucial block! Denies opponent's winning 5-in-a-row!` };
  }

  // 3. Line building evaluation for AI
  const myConsecutive = countMaxConsecutive(board, row, col, myColor);
  let baseScore = 0;

  if (myConsecutive >= 4) {
    baseScore = 3500; // Ready for a 5-in-a-row next turn!
  } else if (myConsecutive === 3) {
    baseScore = 1200;
  } else if (myConsecutive === 2) {
    baseScore = 400;
  } else {
    baseScore = 100;
  }

  // Jack priority bonuses
  if (card.jackType === 'TWO_EYED') {
    // Save 2-eyed Jack for high value moves (completing or making 4-in-a-row)
    if (myConsecutive >= 4 || highestOpponentThreat >= 8000) {
      baseScore += 500;
    } else {
      baseScore -= 600; // Prefer saving wild Jack for clutch plays
    }
  }

  // Corner proximity bonus (adjacent to FREE corner)
  const isNearCorner =
    (row <= 1 && (col <= 1 || col >= 8)) ||
    (row >= 8 && (col <= 1 || col >= 8));
  if (isNearCorner) {
    baseScore += 180;
  }

  // Center board bonus
  const distFromCenter = Math.abs(row - 4.5) + Math.abs(col - 4.5);
  baseScore += Math.max(0, 100 - distFromCenter * 10);

  // Add a touch of natural randomness
  baseScore += Math.floor(Math.random() * 25);

  return { score: baseScore + highestOpponentThreat, reason: `Strategic line advancement (${myConsecutive + 1} connected chips)` };
}

// Count maximum consecutive friendly / wild chips through (r, c)
function countMaxConsecutive(
  board: BoardCell[][],
  r: number,
  c: number,
  color: ChipColor
): number {
  const directions = [
    [0, 1],   // horizontal
    [1, 0],   // vertical
    [1, 1],   // diagonal \
    [-1, 1],  // diagonal /
  ];

  let maxLen = 0;

  for (const [dr, dc] of directions) {
    let len = 1;

    // Forward direction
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

    // Backward direction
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
