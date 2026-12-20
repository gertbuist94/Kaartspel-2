import test from 'node:test';
import assert from 'node:assert/strict';
import { SpiderGame, cloneState } from '../src/game.js';
import {
  SAVE_KEY,
  isValidState,
  loadGame,
  saveGame
} from '../src/storage.js';

function seededRandom(seed = 123456789) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function makeStorage() {
  const data = new Map();
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    }
  };
}

test('a new game state passes save validation', () => {
  const game = new SpiderGame(4, seededRandom());
  assert.equal(isValidState(game.state), true);
});

test('real moves and undos remain valid for persistence', () => {
  const game = new SpiderGame(4, seededRandom());
  const hint = game.getHint();
  if (hint.type === 'move') {
    assert.equal(game.moveCards(hint.fromColumn, hint.cardIndex, hint.toColumn).ok, true);
  } else {
    assert.equal(game.deal().ok, true);
  }
  assert.equal(isValidState(game.state), true);

  assert.equal(game.undo(), true);
  assert.equal(isValidState(game.state), true);
});

test('save and load restore the current game and recent undo history', () => {
  const source = new SpiderGame(2, seededRandom());
  source.undoStack.push(cloneState(source.state));
  const expected = cloneState(source.state);
  const storage = makeStorage();

  assert.equal(saveGame(source, storage), true);
  const target = new SpiderGame(4, seededRandom(99));
  assert.equal(loadGame(target, storage), true);
  assert.deepEqual(target.state, expected);
  assert.equal(target.state.difficulty, 2);
  assert.equal(target.undoStack.length, 1);
});

test('save payloads are versioned and limit persisted undo history to 20', () => {
  const game = new SpiderGame(1, seededRandom());
  for (let index = 0; index < 25; index += 1) {
    game.undoStack.push(cloneState(game.state));
  }
  const storage = makeStorage();

  assert.equal(saveGame(game, storage), true);
  const payload = JSON.parse(storage.getItem(SAVE_KEY));
  assert.equal(payload.version, 1);
  assert.equal(payload.undoStack.length, 20);

  const target = new SpiderGame(4, seededRandom());
  assert.equal(loadGame(target, storage), true);
  assert.equal(target.undoStack.length, 20);
});

test('corrupted JSON is ignored without changing the current game', () => {
  const storage = makeStorage();
  storage.setItem(SAVE_KEY, '{broken');
  const game = new SpiderGame(4, seededRandom());
  const before = cloneState(game.state);

  assert.equal(loadGame(game, storage), false);
  assert.deepEqual(game.state, before);
});

test('invalid cards and inconsistent scores are rejected', () => {
  const source = new SpiderGame(4, seededRandom());
  const storage = makeStorage();
  const payload = { version: 1, state: cloneState(source.state), undoStack: [] };
  payload.state.tableau[0][0].id = payload.state.tableau[1][0].id;
  storage.setItem(SAVE_KEY, JSON.stringify(payload));
  const target = new SpiderGame(4, seededRandom(99));
  const before = cloneState(target.state);
  assert.equal(loadGame(target, storage), false);
  assert.deepEqual(target.state, before);

  payload.state = cloneState(source.state);
  payload.state.score += 1;
  storage.setItem(SAVE_KEY, JSON.stringify(payload));
  assert.equal(loadGame(target, storage), false);
  assert.deepEqual(target.state, before);
});

test('invalid undo history is discarded while the valid current game is restored', () => {
  const source = new SpiderGame(2, seededRandom());
  const storage = makeStorage();
  const payload = {
    version: 1,
    state: cloneState(source.state),
    undoStack: [{ invalid: true }]
  };
  storage.setItem(SAVE_KEY, JSON.stringify(payload));
  const target = new SpiderGame(4, seededRandom(99));

  assert.equal(loadGame(target, storage), true);
  assert.deepEqual(target.state, source.state);
  assert.deepEqual(target.undoStack, []);
});

test('blocked browser storage fails safely without changing the game', () => {
  const storage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    }
  };
  const game = new SpiderGame(4, seededRandom());
  const before = cloneState(game.state);

  assert.equal(saveGame(game, storage), false);
  assert.equal(loadGame(game, storage), false);
  assert.deepEqual(game.state, before);
});

test('a valid won game can be saved and restored', () => {
  const source = new SpiderGame(4, seededRandom());
  source.state = {
    difficulty: 4,
    tableau: Array.from({ length: 10 }, () => []),
    stock: [],
    completedRuns: ['spades', 'spades', 'hearts', 'hearts', 'diamonds', 'diamonds', 'clubs', 'clubs'],
    score: 1300,
    moves: 0,
    status: 'won'
  };
  source.undoStack = [];
  const storage = makeStorage();

  assert.equal(isValidState(source.state), true);
  assert.equal(saveGame(source, storage), true);
  const target = new SpiderGame(1, seededRandom(99));
  assert.equal(loadGame(target, storage), true);
  assert.equal(target.state.status, 'won');
  assert.equal(target.state.completedRuns.length, 8);
  assert.equal(target.state.score, 1300);
});
