import {
  DIFFICULTIES,
  SUITS,
  TABLEAU_COLUMNS,
  TARGET_RUNS
} from './game.js';

export const SAVE_KEY = 'kaartspel-spider-save-v1';
const SAVE_VERSION = 1;
const UNDO_LIMIT = 20;
const TOTAL_CARDS = 104;

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isSuit(suit, allowedSuits) {
  return typeof suit === 'string'
    && Object.prototype.hasOwnProperty.call(SUITS, suit)
    && allowedSuits.includes(suit);
}

function isValidCard(card, allowedSuits) {
  return Boolean(card)
    && typeof card.id === 'string'
    && card.id.length > 0
    && Number.isInteger(card.rank)
    && card.rank >= 1
    && card.rank <= 13
    && isSuit(card.suit, allowedSuits)
    && typeof card.faceUp === 'boolean';
}

export function isValidState(state) {
  if (!state || ![1, 2, 4].includes(state.difficulty)) return false;
  if (!Array.isArray(state.tableau) || state.tableau.length !== TABLEAU_COLUMNS) return false;
  if (!Array.isArray(state.stock) || !Array.isArray(state.completedRuns)) return false;
  if (!Number.isInteger(state.score) || !Number.isInteger(state.moves) || state.moves < 0) return false;
  if (!['playing', 'won'].includes(state.status)) return false;
  if (state.completedRuns.length > TARGET_RUNS) return false;
  if (state.stock.length > 50 || state.stock.length % TABLEAU_COLUMNS !== 0) return false;

  const allowedSuits = DIFFICULTIES[state.difficulty].suits;
  if (!state.completedRuns.every((suit) => isSuit(suit, allowedSuits))) return false;
  if (state.score !== 500 - state.moves + state.completedRuns.length * 100) return false;
  if ((state.status === 'won') !== (state.completedRuns.length === TARGET_RUNS)) return false;

  const cards = [...state.tableau.flat(), ...state.stock];
  if (cards.length + state.completedRuns.length * 13 !== TOTAL_CARDS) return false;
  if (!cards.every((card) => isValidCard(card, allowedSuits))) return false;
  if (new Set(cards.map((card) => card.id)).size !== cards.length) return false;
  if (state.stock.some((card) => card.faceUp)) return false;

  for (const column of state.tableau) {
    let foundFaceUp = false;
    for (const card of column) {
      if (card.faceUp) {
        foundFaceUp = true;
      } else if (foundFaceUp) {
        return false;
      }
    }
    if (column.length > 0 && !column[column.length - 1].faceUp) return false;
  }

  return true;
}

export function saveGame(game, storage) {
  const target = resolveStorage(storage);
  if (!target || !isValidState(game.state)) return false;

  try {
    const payload = {
      version: SAVE_VERSION,
      state: game.state,
      undoStack: game.undoStack.slice(-UNDO_LIMIT)
    };
    target.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(game, storage) {
  const target = resolveStorage(storage);
  if (!target) return false;

  try {
    const raw = target.getItem(SAVE_KEY);
    if (!raw) return false;
    const payload = JSON.parse(raw);
    if (payload?.version !== SAVE_VERSION || !isValidState(payload.state)) return false;

    const history = Array.isArray(payload.undoStack) ? payload.undoStack : [];
    const validHistory = history.every((snapshot) => (
      isValidState(snapshot) && snapshot.difficulty === payload.state.difficulty
    ));

    game.state = payload.state;
    game.undoStack = validHistory ? history.slice(-UNDO_LIMIT) : [];
    return true;
  } catch {
    return false;
  }
}
