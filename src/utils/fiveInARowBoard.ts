import { BoardCell, Card, ChipColor, JackType, Rank, RowLine, Suit, SuitCode } from '../types/game';

// Official 5-in-a-Row 10x10 board arrangement
export const BOARD_LAYOUT: string[][] = [
  ['FREE', '2S',  '3S',  '4S',  '5S',  '6S',  '7S',  '8S',  '9S',  'FREE'],
  ['6C',   '5C',  '4C',  '3C',  '2C',  'AH',  'KH',  'QH',  '10H', '10S' ],
  ['7C',   'AS',  '2D',  '3D',  '4D',  '5D',  '6D',  '7D',  '9H',  'QS'  ],
  ['8C',   'KS',  '6C',  '5C',  '4C',  '3C',  '2C',  '8D',  '8H',  'KS'  ],
  ['9C',   'QS',  '7C',  '6H',  '5H',  '4H',  'AH',  '9D',  '7H',  'AS'  ],
  ['10C',  '10S', '8C',  '7H',  '2H',  '3H',  'KH',  '10D', '6H',  '2D'  ],
  ['QC',   '9S',  '9C',  '8H',  '9H',  '10H', 'QH',  'QD',  '5H',  '3D'  ],
  ['KC',   '8S',  '10C', 'QC',  'KC',  'AC',  'AD',  'KD',  '4H',  '4D'  ],
  ['AC',   '7S',  '6S',  '5S',  '4S',  '3S',  '2S',  '2H',  '3H',  '5D'  ],
  ['FREE', 'AD',  'KD',  'QD',  '10D', '9D',  '8D',  '7D',  '6D',  'FREE'],
];

export function parseCardCode(code: string, idPrefix = 'card'): Card | null {
  if (code === 'FREE') return null;

  const suitChar = code.slice(-1) as SuitCode;
  const rankStr = code.slice(0, -1) as Rank;

  const suitMap: Record<SuitCode, Suit> = {
    'S': '♠',
    'H': '♥',
    'D': '♦',
    'C': '♣',
  };

  const suit = suitMap[suitChar] || '♠';
  const isRed = suit === '♥' || suit === '♦';

  let jackType: JackType = 'NONE';
  if (rankStr === 'J') {
    // Two-eyed: Clubs & Diamonds
    if (suitChar === 'C' || suitChar === 'D') {
      jackType = 'TWO_EYED';
    } else {
      jackType = 'ONE_EYED';
    }
  }

  return {
    id: `${idPrefix}-${code}-${Math.random().toString(36).substring(2, 7)}`,
    rank: rankStr,
    suit,
    suitCode: suitChar,
    label: `${rankStr}${suit}`,
    isRed,
    jackType,
  };
}

export function initializeBoard(): BoardCell[][] {
  return BOARD_LAYOUT.map((row, r) =>
    row.map((code, c) => ({
      row: r,
      col: c,
      code,
      card: parseCardCode(code, `board-${r}-${c}`),
      isCorner: code === 'FREE',
      chip: null,
      lockedInRow: false,
      rowId: null,
    }))
  );
}

// Build standard 5-in-a-Row double deck (104 cards, with 8 Jacks)
export function createDeck(): Card[] {
  const suits: SuitCode[] = ['S', 'H', 'D', 'C'];
  const ranks: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const deck: Card[] = [];

  // Two standard 52-card decks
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

export function shuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Find matching spaces for a given card
export function getPlayableSpaces(
  board: BoardCell[][],
  card: Card,
  currentPlayerColor: ChipColor
): { row: number; col: number; action: 'place' | 'remove' }[] {
  const spaces: { row: number; col: number; action: 'place' | 'remove' }[] = [];

  // Two-Eyed Jack: WILD, can place on any empty non-corner space
  if (card.jackType === 'TWO_EYED') {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = board[r][c];
        if (!cell.isCorner && cell.chip === null) {
          spaces.push({ row: r, col: c, action: 'place' });
        }
      }
    }
    return spaces;
  }

  // One-Eyed Jack: REMOVER, can remove any opponent chip NOT locked in a completed 5-in-a-row
  if (card.jackType === 'ONE_EYED') {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const cell = board[r][c];
        if (
          !cell.isCorner &&
          cell.chip !== null &&
          cell.chip !== currentPlayerColor &&
          !cell.lockedInRow
        ) {
          spaces.push({ row: r, col: c, action: 'remove' });
        }
      }
    }
    return spaces;
  }

  // Normal card: matches exact rank and suit on board, space must be empty
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const cell = board[r][c];
      if (!cell.isCorner && cell.code === `${card.rank}${card.suitCode}` && cell.chip === null) {
        spaces.push({ row: r, col: c, action: 'place' });
      }
    }
  }

  return spaces;
}

// Check if a normal card is a "Dead Card" (both spaces on board are occupied)
export function isDeadCard(board: BoardCell[][], card: Card): boolean {
  if (card.jackType !== 'NONE') return false; // Jacks are never dead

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

/**
 * Detect all valid 5-in-a-row completedRows on the board.
 * Respects:
 * 1. 4 free corners count as wild for any player.
 * 2. Two completedRows may share at most 1 common chip.
 * 3. Returns the list of 5-in-a-row lines and updates locked flags.
 */
export function detectFiveInARows(board: BoardCell[][]): {
  completedRows: RowLine[];
  updatedBoard: BoardCell[][];
} {
  // Reset lockedInRow and rowId before scanning from scratch so all completedRows
  // (existing and newly formed) are evaluated cleanly and accurately counted!
  const newBoard: BoardCell[][] = board.map(row =>
    row.map(cell => ({
      ...cell,
      lockedInRow: false,
      rowId: null,
    }))
  );
  const completedRows: RowLine[] = [];
  const players: ChipColor[] = ['blue', 'green', 'red', 'amber', 'purple'];

  // Check every player
  for (const color of players) {
    // 1. Horizontal check
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c <= 5; c++) {
        checkAndRecord(r, c, 0, 1, color);
      }
    }

    // 2. Vertical check
    for (let r = 0; r <= 5; r++) {
      for (let c = 0; c < 10; c++) {
        checkAndRecord(r, c, 1, 0, color);
      }
    }

    // 3. Diagonal down-right (\)
    for (let r = 0; r <= 5; r++) {
      for (let c = 0; c <= 5; c++) {
        checkAndRecord(r, c, 1, 1, color);
      }
    }

    // 4. Diagonal up-right (/)
    for (let r = 4; r < 10; r++) {
      for (let c = 0; c <= 5; c++) {
        checkAndRecord(r, c, -1, 1, color);
      }
    }
  }

  function checkAndRecord(
    startR: number,
    startC: number,
    dr: number,
    dc: number,
    color: ChipColor
  ) {
    const lineCells: { row: number; col: number }[] = [];

    for (let i = 0; i < 5; i++) {
      const currR = startR + dr * i;
      const currC = startC + dc * i;
      const cell = newBoard[currR][currC];

      if (cell.isCorner) {
        lineCells.push({ row: currR, col: currC });
      } else if (cell.chip === color) {
        lineCells.push({ row: currR, col: currC });
      } else {
        return; // Broken line
      }
    }

    // Valid 5-line found! Check sharing constraint:
    // How many non-corner chips in this line are already part of another 5-in-a-row of the SAME color?
    // Rule: At most 1 chip may be shared between two completedRows of the same color.
    const nonCornerLocked = lineCells.filter(
      pos =>
        !newBoard[pos.row][pos.col].isCorner &&
        newBoard[pos.row][pos.col].lockedInRow &&
        newBoard[pos.row][pos.col].chip === color
    );

    // If this exact line is already recorded for this color, skip
    const alreadyIdentified = completedRows.some(
      seq =>
        seq.color === color &&
        seq.cells.every(pos => lineCells.some(lp => lp.row === pos.row && lp.col === pos.col))
    );
    if (alreadyIdentified) return;

    if (nonCornerLocked.length <= 1) {
      const seqId = `seq-${color}-${startR}-${startC}-${dr}-${dc}`;
      completedRows.push({
        id: seqId,
        color,
        cells: lineCells,
      });

      // Lock these cells so 1-eyed Jack cannot remove them
      lineCells.forEach(pos => {
        newBoard[pos.row][pos.col].lockedInRow = true;
        newBoard[pos.row][pos.col].rowId = seqId;
      });
    }
  }

  return { completedRows, updatedBoard: newBoard };
}
