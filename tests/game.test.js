import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTIES,
  SpiderGame,
  cloneState,
  createDeck,
  createInitialState,
  rankLabel
} from '../src/game.js';

let nextCardId = 0;

function makeCard(rank, suit = 'spades', faceUp = true) {
  nextCardId += 1;
  return { id: `test-${nextCardId}`, rank, suit, faceUp };
}

function seededRandom(seed = 123456789) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function makeEmptyGame(difficulty = 1) {
  const game = new SpiderGame(difficulty, seededRandom());
  game.state = {
    difficulty,
    tableau: Array.from({ length: 10 }, () => []),
    stock: [],
    completedRuns: [],
    score: 500,
    moves: 0,
    status: 'playing'
  };
  game.undoStack = [];
  return game;
}

function makeRun(suit, startRank = 13, endRank = 1, faceUp = true) {
  const cards = [];
  for (let rank = startRank; rank >= endRank; rank -= 1) {
    cards.push(makeCard(rank, suit, faceUp));
  }
  return cards;
}

test('rank labels use Dutch face-card abbreviations', () => {
  assert.equal(rankLabel(1), 'A');
  assert.equal(rankLabel(11), 'B');
  assert.equal(rankLabel(12), 'V');
  assert.equal(rankLabel(13), 'H');
  assert.equal(rankLabel(10), '10');
});

test('each difficulty creates a shuffled 104-card deck with the correct composition', () => {
  for (const difficulty of [1, 2, 4]) {
    const deck = createDeck(difficulty, seededRandom(difficulty));
    const config = DIFFICULTIES[difficulty];
    assert.equal(deck.length, 104);
    assert.equal(new Set(deck.map((card) => card.id)).size, 104);
    assert.ok(deck.every((card) => !card.faceUp));
    assert.deepEqual([...new Set(deck.map((card) => card.suit))].sort(), [...config.suits].sort());

    for (const suit of config.suits) {
      for (let rank = 1; rank <= 13; rank += 1) {
        const matching = deck.filter((card) => card.suit === suit && card.rank === rank);
        assert.equal(matching.length, config.copies);
      }
    }
  }
});

test('the initial deal creates ten tableau columns and a 50-card stock', () => {
  const state = createInitialState(2, seededRandom(77));
  assert.deepEqual(state.tableau.map((column) => column.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
  assert.equal(state.stock.length, 50);
  assert.equal(state.tableau.flat().length + state.stock.length, 104);
  assert.equal(state.score, 500);
  assert.equal(state.moves, 0);
  assert.equal(state.status, 'playing');
  assert.deepEqual(state.completedRuns, []);

  for (const column of state.tableau) {
    assert.ok(column.slice(0, -1).every((card) => !card.faceUp));
    assert.equal(column[column.length - 1].faceUp, true);
  }
  assert.ok(state.stock.every((card) => !card.faceUp));
});

test('only face-up same-suit unbroken descending sequences can move as a group', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [
    makeCard(9, 'hearts', false),
    makeCard(8, 'spades'),
    makeCard(7, 'spades'),
    makeCard(6, 'spades')
  ];
  game.state.tableau[1] = [
    makeCard(5, 'hearts'),
    makeCard(4, 'spades'),
    makeCard(3, 'spades')
  ];
  game.state.tableau[2] = [makeCard(5), makeCard(3)];

  assert.deepEqual(game.getMovableSequence(0, 1).map((card) => card.rank), [8, 7, 6]);
  assert.equal(game.getMovableSequence(0, 0), null);
  assert.equal(game.getMovableSequence(1, 0), null);
  assert.deepEqual(game.getMovableSequence(1, 1).map((card) => card.rank), [4, 3]);
  assert.deepEqual(game.getMovableSequence(1, 2).map((card) => card.rank), [3]);
  assert.equal(game.getMovableSequence(2, 0), null);
  assert.deepEqual(game.getMovableSequence(2, 1).map((card) => card.rank), [3]);
  assert.equal(game.getMovableSequence(9, 0), null);
  assert.equal(game.getMovableSequence(-1, 0), null);
});

test('a legal same-suit move flips the exposed card and undo restores the board for 1 point', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [
    makeCard(2, 'clubs', false),
    makeCard(8, 'hearts'),
    makeCard(7, 'hearts'),
    makeCard(6, 'hearts')
  ];
  game.state.tableau[1] = [makeCard(9, 'clubs')];
  const before = cloneState(game.state);

  const result = game.moveCards(0, 1, 1);
  assert.equal(result.ok, true);
  assert.equal(result.moved, 3);
  assert.equal(result.flipped, true);
  assert.deepEqual(game.state.tableau[1].map((card) => card.rank), [9, 8, 7, 6]);
  assert.equal(game.state.tableau[0].length, 1);
  assert.equal(game.state.tableau[0][0].faceUp, true);
  assert.equal(game.state.moves, 1);
  assert.equal(game.state.score, 499);
  assert.equal(game.canUndo, true);

  assert.equal(game.undo(), true);
  const expected = cloneState(before);
  expected.score -= 2;
  expected.moves += 2;
  assert.deepEqual(game.state, expected);
  assert.equal(game.canUndo, false);
  assert.equal(game.undo(), false);
  assert.deepEqual(game.state, expected);
});

test('illegal moves do not change state or create an undo entry', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(5)];
  game.state.tableau[1] = [makeCard(7)];
  game.state.tableau[2] = [makeCard(6, 'hearts'), makeCard(5, 'spades')];
  const before = cloneState(game.state);

  assert.equal(game.moveCards(0, 0, 1).ok, false);
  assert.equal(game.moveCards(0, 0, 0).ok, false);
  assert.equal(game.moveCards(2, 0, 3).ok, false);
  assert.deepEqual(game.state, before);
  assert.equal(game.canUndo, false);
});

test('a partial column can move to an empty column', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(4, 'clubs', false), makeCard(5, 'hearts')];

  const result = game.moveCards(0, 1, 4);
  assert.equal(result.ok, true);
  assert.equal(game.state.tableau[4].length, 1);
  assert.equal(game.state.tableau[4][0].rank, 5);
  assert.equal(game.state.tableau[0][0].faceUp, true);
});

test('empty columns accept a whole column or one card from a mixed-suit stack', () => {
  const wholeColumn = makeEmptyGame();
  wholeColumn.state.tableau[0] = [makeCard(6)];
  assert.equal(wholeColumn.moveCards(0, 0, 1).ok, true);
  assert.equal(wholeColumn.state.tableau[0].length, 0);
  assert.equal(wholeColumn.state.tableau[1].length, 1);

  const mixedStack = makeEmptyGame();
  mixedStack.state.tableau[0] = [makeCard(8, 'hearts'), makeCard(7, 'spades')];
  assert.equal(mixedStack.moveCards(0, 0, 1).ok, false);
  assert.equal(mixedStack.moveCards(0, 1, 1).ok, true);
  assert.equal(mixedStack.state.tableau[0].length, 1);
  assert.equal(mixedStack.state.tableau[0][0].rank, 8);
  assert.equal(mixedStack.state.tableau[1][0].rank, 7);
});

test('a same-suit king-to-ace run is removed and awards 100 points', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(1, 'hearts')];
  game.state.tableau[1] = makeRun('hearts', 13, 2);
  const before = cloneState(game.state);

  const result = game.moveCards(0, 0, 1);
  assert.equal(result.ok, true);
  assert.equal(result.completedRuns, 1);
  assert.deepEqual(game.state.completedRuns, ['hearts']);
  assert.equal(game.state.tableau[0].length, 0);
  assert.equal(game.state.tableau[1].length, 0);
  assert.equal(game.state.score, 599);
  assert.equal(game.state.moves, 1);

  game.undo();
  const expected = cloneState(before);
  expected.score -= 2;
  expected.moves += 2;
  assert.deepEqual(game.state, expected);
});

test('a mixed-suit king-to-ace run stays on the tableau', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(1, 'hearts')];
  game.state.tableau[1] = makeRun('spades', 13, 2);

  const result = game.moveCards(0, 0, 1);
  assert.equal(result.ok, true);
  assert.equal(result.completedRuns, 0);
  assert.equal(game.state.tableau[1].length, 13);
  assert.deepEqual(game.state.completedRuns, []);
  assert.equal(game.state.score, 499);
});

test('removing a run flips a newly exposed card and can remove consecutive runs', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(1, 'hearts')];
  game.state.tableau[1] = [makeCard(9, 'clubs', false), ...makeRun('hearts', 13, 2)];
  game.moveCards(0, 0, 1);
  assert.equal(game.state.tableau[1].length, 1);
  assert.equal(game.state.tableau[1][0].faceUp, true);

  const consecutive = makeEmptyGame();
  consecutive.state.tableau[0] = [...makeRun('spades'), ...makeRun('hearts')];
  const removed = consecutive.removeCompletedRuns();
  assert.equal(removed, 2);
  assert.deepEqual(consecutive.state.completedRuns, ['hearts', 'spades']);
  assert.equal(consecutive.state.tableau[0].length, 0);
  assert.equal(consecutive.state.score, 700);
});

test('dealing adds one face-up card to every column and can be undone', () => {
  const game = makeEmptyGame();
  game.state.tableau = Array.from({ length: 10 }, (_, index) => [makeCard(index + 1)]);
  game.state.stock = Array.from({ length: 10 }, (_, index) => makeCard(index + 1, 'hearts', false));
  const before = cloneState(game.state);

  const result = game.deal();
  assert.equal(result.ok, true);
  assert.equal(game.state.stock.length, 0);
  assert.ok(game.state.tableau.every((column) => column.length === 2 && column[1].faceUp));
  assert.equal(game.state.moves, 1);
  assert.equal(game.state.score, 499);

  game.undo();
  const expected = cloneState(before);
  expected.score -= 2;
  expected.moves += 2;
  assert.deepEqual(game.state, expected);
});

test('dealing is blocked while any tableau column is empty', () => {
  const game = makeEmptyGame();
  game.state.tableau = Array.from({ length: 10 }, (_, index) => (
    index === 0 ? [] : [makeCard(5)]
  ));
  game.state.stock = Array.from({ length: 10 }, () => makeCard(2, 'hearts', false));
  const before = cloneState(game.state);

  const result = game.deal();
  assert.equal(result.ok, false);
  assert.match(result.reason, /lege kolom/i);
  assert.deepEqual(game.state, before);
  assert.equal(game.canUndo, false);
});

test('completing the eighth run wins the game and undo resumes play', () => {
  const game = makeEmptyGame();
  game.state.completedRuns = Array(7).fill('spades');
  game.state.score = 1200;
  game.state.tableau[0] = [makeCard(1, 'spades')];
  game.state.tableau[1] = makeRun('spades', 13, 2);

  const result = game.moveCards(0, 0, 1);
  assert.equal(result.won, true);
  assert.equal(game.state.status, 'won');
  assert.equal(game.state.completedRuns.length, 8);
  assert.equal(game.moveCards(1, 0, 2).ok, false);
  assert.equal(game.deal().ok, false);

  assert.equal(game.undo(), true);
  assert.equal(game.state.status, 'playing');
  assert.equal(game.state.completedRuns.length, 7);
  assert.equal(game.state.score, 1198);
  assert.equal(game.state.moves, 2);
});

test('repeated undos charge every action without refunding earlier moves', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(5)];
  game.state.tableau[1] = [makeCard(6)];

  game.moveCards(0, 0, 1);
  game.undo();
  assert.equal(game.state.score, 498);
  assert.equal(game.state.moves, 2);

  game.moveCards(0, 0, 1);
  game.undo();
  assert.equal(game.state.score, 496);
  assert.equal(game.state.moves, 4);
  assert.equal(game.state.tableau[0].length, 1);
  assert.equal(game.state.tableau[1].length, 1);
});

test('hints prioritize revealing a card and fall back to a legal deal', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(2, 'clubs', false), makeCard(7, 'hearts')];
  game.state.tableau[1] = [makeCard(8, 'spades')];
  const hint = game.getHint();
  assert.equal(hint.type, 'move');
  assert.equal(hint.fromColumn, 0);
  assert.equal(hint.cardIndex, 1);
  assert.equal(hint.toColumn, 1);

  const dealGame = makeEmptyGame();
  dealGame.state.tableau = Array.from({ length: 10 }, () => [makeCard(5)]);
  dealGame.state.stock = Array.from({ length: 10 }, () => makeCard(2, 'hearts', false));
  assert.deepEqual(dealGame.getHint(), { type: 'deal' });

  dealGame.state.tableau[0] = [];
  assert.equal(dealGame.getHint(), null);
});

test('a new game resets progress, difficulty, and undo history', () => {
  const game = makeEmptyGame();
  game.state.tableau[0] = [makeCard(5)];
  game.state.tableau[1] = [makeCard(6)];
  game.moveCards(0, 0, 1);
  assert.equal(game.canUndo, true);

  game.newGame(2);
  assert.equal(game.state.difficulty, 2);
  assert.equal(game.state.score, 500);
  assert.equal(game.state.moves, 0);
  assert.equal(game.state.stock.length, 50);
  assert.equal(game.canUndo, false);
  assert.ok(game.state.tableau.flat().every((card) => ['spades', 'hearts'].includes(card.suit)));
});
