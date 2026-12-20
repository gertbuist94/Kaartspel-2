export const TABLEAU_COLUMNS = 10;
export const TARGET_RUNS = 8;

export const SUITS = Object.freeze({
  spades: Object.freeze({ name: 'spades', symbol: '♠', color: 'black' }),
  hearts: Object.freeze({ name: 'hearts', symbol: '♥', color: 'red' }),
  diamonds: Object.freeze({ name: 'diamonds', symbol: '♦', color: 'red' }),
  clubs: Object.freeze({ name: 'clubs', symbol: '♣', color: 'black' })
});

export const DIFFICULTIES = Object.freeze({
  1: Object.freeze({
    label: 'Makkelijk',
    description: '1 symbool',
    suits: Object.freeze(['spades']),
    copies: 8
  }),
  2: Object.freeze({
    label: 'Gemiddeld',
    description: '2 symbolen',
    suits: Object.freeze(['spades', 'hearts']),
    copies: 4
  }),
  4: Object.freeze({
    label: 'Moeilijk',
    description: '4 symbolen',
    suits: Object.freeze(['spades', 'hearts', 'diamonds', 'clubs']),
    copies: 2
  })
});

export function parseDifficulty(value) {
  const difficulty = Number(value);
  if (![1, 2, 4].includes(difficulty)) {
    throw new RangeError('Kies 1, 2 of 4 symbolen.');
  }
  return difficulty;
}

export function rankLabel(rank) {
  if (rank === 1) return 'A';
  if (rank === 11) return 'B';
  if (rank === 12) return 'V';
  if (rank === 13) return 'H';
  return String(rank);
}

export function createDeck(difficulty, random = Math.random) {
  const level = parseDifficulty(difficulty);
  const config = DIFFICULTIES[level];
  const cards = [];

  for (const suit of config.suits) {
    for (let copy = 0; copy < config.copies; copy += 1) {
      for (let rank = 1; rank <= 13; rank += 1) {
        cards.push({
          id: `${suit}-${rank}-${copy}`,
          rank,
          suit,
          faceUp: false
        });
      }
    }
  }

  for (let index = cards.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [cards[index], cards[target]] = [cards[target], cards[index]];
  }

  return cards;
}

export function createInitialState(difficulty = 4, random = Math.random) {
  const level = parseDifficulty(difficulty);
  const deck = createDeck(level, random);
  const tableau = Array.from({ length: TABLEAU_COLUMNS }, () => []);

  for (let columnIndex = 0; columnIndex < TABLEAU_COLUMNS; columnIndex += 1) {
    const cardCount = columnIndex < 4 ? 6 : 5;
    for (let row = 0; row < cardCount; row += 1) {
      const card = deck.pop();
      card.faceUp = row === cardCount - 1;
      tableau[columnIndex].push(card);
    }
  }

  return {
    difficulty: level,
    tableau,
    stock: deck,
    completedRuns: [],
    score: 500,
    moves: 0,
    status: 'playing'
  };
}

export function cloneState(state) {
  return {
    difficulty: state.difficulty,
    tableau: state.tableau.map((column) => column.map((card) => ({ ...card }))),
    stock: state.stock.map((card) => ({ ...card })),
    completedRuns: [...state.completedRuns],
    score: state.score,
    moves: state.moves,
    status: state.status
  };
}

export class SpiderGame {
  constructor(difficulty = 4, random = Math.random) {
    this.random = random;
    this.undoStack = [];
    this.state = createInitialState(difficulty, this.random);
  }

  newGame(difficulty = this.state.difficulty) {
    this.state = createInitialState(difficulty, this.random);
    this.undoStack = [];
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  getMovableSequence(columnIndex, cardIndex) {
    if (!Number.isInteger(columnIndex) || !Number.isInteger(cardIndex)) return null;
    const column = this.state.tableau[columnIndex];
    if (!column || cardIndex < 0 || cardIndex >= column.length) return null;
    if (!column[cardIndex].faceUp) return null;
    const suit = column[cardIndex].suit;

    for (let index = cardIndex; index < column.length; index += 1) {
      if (!column[index].faceUp || column[index].suit !== suit) return null;
      if (index > cardIndex && column[index - 1].rank !== column[index].rank + 1) {
        return null;
      }
    }

    return column.slice(cardIndex);
  }

  canMove(fromColumn, cardIndex, toColumn) {
    if (this.state.status !== 'playing') return false;
    if (fromColumn === toColumn) return false;
    const sequence = this.getMovableSequence(fromColumn, cardIndex);
    const destination = this.state.tableau[toColumn];
    if (!sequence || !destination) return false;
    if (destination.length === 0) return true;
    const topCard = destination[destination.length - 1];
    return topCard.faceUp && topCard.rank === sequence[0].rank + 1;
  }

  moveCards(fromColumn, cardIndex, toColumn) {
    if (this.state.status !== 'playing') {
      return { ok: false, reason: 'Dit spel is afgelopen. Start een nieuw spel om opnieuw te spelen.' };
    }

    const sequence = this.getMovableSequence(fromColumn, cardIndex);
    if (!sequence) {
      return { ok: false, reason: 'Kies een losse open kaart of een aflopende reeks van hetzelfde symbool.' };
    }
    if (!this.canMove(fromColumn, cardIndex, toColumn)) {
      return { ok: false, reason: 'Leg die reeks op een kaart die één rang hoger is of in een lege kolom.' };
    }

    const before = cloneState(this.state);
    const movingCards = this.state.tableau[fromColumn].splice(cardIndex);
    this.state.tableau[toColumn].push(...movingCards);

    let flipped = false;
    const sourceColumn = this.state.tableau[fromColumn];
    const exposedCard = sourceColumn[sourceColumn.length - 1];
    if (exposedCard && !exposedCard.faceUp) {
      exposedCard.faceUp = true;
      flipped = true;
    }

    const completedRuns = this.finishTurn();
    this.undoStack.push(before);

    return {
      ok: true,
      moved: movingCards.length,
      flipped,
      completedRuns,
      won: this.state.status === 'won'
    };
  }

  deal() {
    if (this.state.status !== 'playing') {
      return { ok: false, reason: 'Dit spel is afgelopen. Start een nieuw spel om opnieuw te spelen.' };
    }
    if (this.state.stock.length < TABLEAU_COLUMNS) {
      return { ok: false, reason: 'Er zijn geen kaarten meer om te delen.' };
    }
    if (this.state.tableau.some((column) => column.length === 0)) {
      return { ok: false, reason: 'Vul elke lege kolom voordat je een nieuwe rij deelt.' };
    }

    const before = cloneState(this.state);
    for (const column of this.state.tableau) {
      const card = this.state.stock.pop();
      card.faceUp = true;
      column.push(card);
    }

    const completedRuns = this.finishTurn();
    this.undoStack.push(before);

    return {
      ok: true,
      completedRuns,
      won: this.state.status === 'won'
    };
  }

  undo() {
    if (this.undoStack.length === 0) return false;
    const currentScore = this.state.score;
    const currentMoves = this.state.moves;
    const currentCompleted = this.state.completedRuns.length;
    const snapshot = this.undoStack.pop();
    const completedDelta = currentCompleted - snapshot.completedRuns.length;
    this.state = snapshot;
    this.state.moves = currentMoves + 1;
    this.state.score = currentScore - 1 - (completedDelta * 100);
    return true;
  }

  getHint() {
    if (this.state.status !== 'playing') return null;
    let bestMove = null;

    for (let fromColumn = 0; fromColumn < TABLEAU_COLUMNS; fromColumn += 1) {
      const source = this.state.tableau[fromColumn];
      for (let cardIndex = 0; cardIndex < source.length; cardIndex += 1) {
        const sequence = this.getMovableSequence(fromColumn, cardIndex);
        if (!sequence) continue;

        for (let toColumn = 0; toColumn < TABLEAU_COLUMNS; toColumn += 1) {
          if (!this.canMove(fromColumn, cardIndex, toColumn)) continue;
          const destination = this.state.tableau[toColumn];
          if (destination.length === 0 && cardIndex === 0) continue;
          const destinationTop = destination[destination.length - 1];
          let priority = sequence.length;

          if (this.wouldCompleteRun(fromColumn, cardIndex, toColumn)) priority += 1000;
          if (cardIndex > 0 && !source[cardIndex - 1].faceUp) priority += 100;
          if (destinationTop) {
            priority += 20;
            if (destinationTop.suit === sequence[0].suit) priority += 15;
          } else {
            priority -= 20;
          }

          if (!bestMove || priority > bestMove.priority) {
            bestMove = { type: 'move', fromColumn, cardIndex, toColumn, priority };
          }
        }
      }
    }

    if (bestMove) return bestMove;
    if (this.state.stock.length >= TABLEAU_COLUMNS && this.state.tableau.every((column) => column.length > 0)) {
      return { type: 'deal' };
    }
    return null;
  }

  wouldCompleteRun(fromColumn, cardIndex, toColumn) {
    const sequence = this.getMovableSequence(fromColumn, cardIndex);
    const destination = this.state.tableau[toColumn];
    if (!sequence || !destination) return false;
    const combined = [...destination, ...sequence];
    if (combined.length < 13) return false;
    const run = combined.slice(-13);
    const suit = run[0].suit;
    return run.every((card, index) => (
      card.faceUp && card.rank === 13 - index && card.suit === suit
    ));
  }

  finishTurn() {
    this.state.moves += 1;
    this.state.score -= 1;
    const completedRuns = this.removeCompletedRuns();
    if (this.state.completedRuns.length === TARGET_RUNS) {
      this.state.status = 'won';
    }
    return completedRuns;
  }

  removeCompletedRuns() {
    let removed = 0;

    for (const column of this.state.tableau) {
      while (column.length >= 13) {
        const run = column.slice(-13);
        const suit = run[0].suit;
        const isComplete = run.every((card, index) => (
          card.faceUp && card.rank === 13 - index && card.suit === suit
        ));
        if (!isComplete) break;

        column.splice(-13);
        this.state.completedRuns.push(suit);
        this.state.score += 100;
        removed += 1;

        const exposedCard = column[column.length - 1];
        if (exposedCard && !exposedCard.faceUp) exposedCard.faceUp = true;
      }
    }

    return removed;
  }
}
