import {
  DIFFICULTIES,
  SUITS,
  SpiderGame,
  parseDifficulty,
  rankLabel
} from './game.js';

const elements = {
  tableau: document.querySelector('#tableau'),
  score: document.querySelector('#score'),
  moves: document.querySelector('#moves'),
  completedCount: document.querySelector('#completed-count'),
  completedRuns: document.querySelector('#completed-runs'),
  difficulty: document.querySelector('#difficulty-select'),
  stock: document.querySelector('#stock-button'),
  stockCount: document.querySelector('#stock-count'),
  message: document.querySelector('#message'),
  newGame: document.querySelector('#new-game-button'),
  undo: document.querySelector('#undo-button'),
  hint: document.querySelector('#hint-button'),
  help: document.querySelector('#help-button'),
  newGameDialog: document.querySelector('#new-game-dialog'),
  newGameForm: document.querySelector('#new-game-form'),
  newGameWarning: document.querySelector('#new-game-warning'),
  cancelNewGame: document.querySelector('#cancel-new-game'),
  helpDialog: document.querySelector('#help-dialog'),
  closeHelp: document.querySelector('#close-help'),
  winDialog: document.querySelector('#win-dialog'),
  finalScore: document.querySelector('#final-score'),
  finalMoves: document.querySelector('#final-moves'),
  viewBoard: document.querySelector('#view-board'),
  playAgain: document.querySelector('#play-again')
};

const game = new SpiderGame(4);
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
let selected = null;
let dragged = null;
let currentHint = null;
let hintTimer = null;
let layoutFrame = null;
let winDialogShown = false;

function cardName(card) {
  return `${rankLabel(card.rank)} of ${SUITS[card.suit].name}`;
}

function announce(text, tone = 'info') {
  elements.message.textContent = text;
  elements.message.dataset.tone = tone;
}

function showDialog(dialog) {
  if (dialog.open) return;
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

function closeDialog(dialog) {
  if (!dialog.open) return;
  if (typeof dialog.close === 'function') {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
}

function clearHintTimer() {
  if (hintTimer !== null) {
    window.clearTimeout(hintTimer);
    hintTimer = null;
  }
}

function createCardElement(card, columnIndex, cardIndex) {
  const isSelected = selected
    && selected.columnIndex === columnIndex
    && cardIndex >= selected.cardIndex;
  const isHinted = currentHint
    && currentHint.type === 'move'
    && currentHint.fromColumn === columnIndex
    && cardIndex >= currentHint.cardIndex;

  if (!card.faceUp) {
    const back = document.createElement('div');
    back.className = 'card card-back';
    back.style.zIndex = String(cardIndex + 1);
    back.setAttribute('aria-hidden', 'true');
    back.innerHTML = '<span>♠</span>';
    return back;
  }

  const suit = SUITS[card.suit];
  const rank = rankLabel(card.rank);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `card face-up ${suit.color}`;
  button.style.zIndex = String(cardIndex + 1);
  button.dataset.column = String(columnIndex);
  button.dataset.index = String(cardIndex);
  button.draggable = finePointer.matches;
  button.setAttribute('aria-label', cardName(card));
  button.setAttribute('aria-pressed', String(Boolean(isSelected)));
  if (isSelected) button.classList.add('is-selected');
  if (isHinted) button.classList.add('is-selected');
  button.innerHTML = `
    <span class="card-corner"><span>${rank}</span><span class="corner-suit">${suit.symbol}</span></span>
    <span class="card-suit" aria-hidden="true">${suit.symbol}</span>
    <span class="card-corner bottom" aria-hidden="true"><span>${rank}</span><span class="corner-suit">${suit.symbol}</span></span>
  `;
  return button;
}

function renderTableau() {
  const fragment = document.createDocumentFragment();

  game.state.tableau.forEach((cards, columnIndex) => {
    const column = document.createElement('div');
    column.className = 'tableau-column';
    column.dataset.column = String(columnIndex);
    column.setAttribute('role', 'group');
    column.setAttribute(
      'aria-label',
      `Column ${columnIndex + 1}, ${cards.length === 0 ? 'empty' : `${cards.length} cards`}`
    );

    if (currentHint?.type === 'move') {
      if (currentHint.fromColumn === columnIndex) column.classList.add('hint-source');
      if (currentHint.toColumn === columnIndex) column.classList.add('hint-target');
    }

    if (cards.length === 0) {
      const empty = document.createElement('button');
      empty.type = 'button';
      empty.className = 'empty-slot';
      empty.textContent = 'Empty';
      empty.setAttribute('aria-label', `Empty column ${columnIndex + 1}`);
      column.append(empty);
    }

    cards.forEach((card, cardIndex) => {
      column.append(createCardElement(card, columnIndex, cardIndex));
    });
    fragment.append(column);
  });

  elements.tableau.replaceChildren(fragment);
  scheduleLayout();
}

function layoutTableau() {
  layoutFrame = null;
  const compact = window.innerWidth < 760;

  for (const column of elements.tableau.children) {
    const cards = [...column.querySelectorAll('.card')];
    const width = column.clientWidth;
    if (!width) continue;

    const cardHeight = width * 1.4;
    const maximumHeight = compact ? 330 : 560;
    const faceUpStep = Math.max(compact ? 18 : 24, width * 0.35);
    const faceDownStep = Math.max(7, width * 0.13);
    const naturalHeight = cards.reduce((height, card, index) => {
      if (index === cards.length - 1) return height + cardHeight;
      return height + (card.classList.contains('face-up') ? faceUpStep : faceDownStep);
    }, 0);
    const availableForOffsets = Math.max(40, maximumHeight - cardHeight);
    const naturalOffsets = Math.max(1, naturalHeight - cardHeight);
    const scale = Math.max(0.7, Math.min(1, availableForOffsets / naturalOffsets));
    let offset = 0;

    cards.forEach((card, index) => {
      if (index > 0) {
        const previous = cards[index - 1];
        const step = previous.classList.contains('face-up') ? faceUpStep : faceDownStep;
        offset += step * scale;
      }
      card.style.top = `${offset}px`;
    });

    const contentHeight = cards.length > 0 ? offset + cardHeight + 12 : cardHeight + 12;
    column.style.height = `${Math.max(compact ? 132 : 170, contentHeight)}px`;
  }
}

function scheduleLayout() {
  if (layoutFrame !== null) window.cancelAnimationFrame(layoutFrame);
  layoutFrame = window.requestAnimationFrame(layoutTableau);
}

function renderStock() {
  const count = game.state.stock.length;
  elements.stockCount.textContent = count === 0 ? 'Empty' : `${count} cards`;
  elements.stock.disabled = count === 0 || game.state.status === 'won';
  elements.stock.classList.toggle('hint-target', currentHint?.type === 'deal');
  elements.stock.setAttribute('aria-label', `Deal 10 cards, ${count} remaining`);
}

function renderCompletedRuns() {
  const fragment = document.createDocumentFragment();

  for (let index = 0; index < 8; index += 1) {
    const suitName = game.state.completedRuns[index];
    const slot = document.createElement('div');
    slot.className = 'completed-slot';

    if (suitName) {
      const suit = SUITS[suitName];
      slot.classList.add('filled', suit.color);
      slot.innerHTML = `<span class="run-suit">${suit.symbol}</span><span class="run-label">K–A</span>`;
      slot.setAttribute('aria-label', `Completed ${suitName} sequence`);
    } else {
      slot.innerHTML = `<span class="run-label">${index + 1}</span>`;
      slot.setAttribute('aria-label', `Empty sequence slot ${index + 1}`);
    }
    fragment.append(slot);
  }

  elements.completedRuns.replaceChildren(fragment);
}

function render() {
  elements.score.textContent = String(game.state.score);
  elements.moves.textContent = String(game.state.moves);
  elements.completedCount.textContent = `${game.state.completedRuns.length} / 8`;
  elements.difficulty.value = String(game.state.difficulty);
  elements.undo.disabled = !game.canUndo;
  elements.hint.disabled = game.state.status === 'won';
  renderStock();
  renderTableau();
  renderCompletedRuns();

  if (game.state.status === 'won' && !winDialogShown) {
    winDialogShown = true;
    elements.finalScore.textContent = String(game.state.score);
    elements.finalMoves.textContent = String(game.state.moves);
    showDialog(elements.winDialog);
  }
}

function attemptMove(fromColumn, cardIndex, toColumn) {
  const result = game.moveCards(fromColumn, cardIndex, toColumn);
  if (!result.ok) {
    announce(result.reason, 'warning');
    return false;
  }

  selected = null;
  currentHint = null;
  clearHintTimer();
  render();

  if (result.won) {
    announce('Congratulations! All eight sequences are complete.', 'success');
  } else if (result.completedRuns > 0) {
    announce(`Sequence complete! You earned ${result.completedRuns * 100} points.`, 'success');
  } else if (result.flipped) {
    announce('Move complete. A new card was revealed.');
  } else {
    announce('Move complete. Choose another card or deal a new row.');
  }
  return true;
}

function dealCards() {
  const result = game.deal();
  if (!result.ok) {
    announce(result.reason, 'warning');
    return;
  }

  selected = null;
  currentHint = null;
  clearHintTimer();
  render();
  if (result.won) {
    announce('Congratulations! All eight sequences are complete.', 'success');
  } else if (result.completedRuns > 0) {
    announce(`New row dealt. ${result.completedRuns * 100} bonus points!`, 'success');
  } else {
    announce('New row dealt. Ten fresh cards are ready to play.');
  }
}

function undoMove() {
  clearHintTimer();
  selected = null;
  currentHint = null;
  closeDialog(elements.winDialog);
  winDialogShown = false;

  if (game.undo()) {
    render();
    announce('Last move undone.');
  } else {
    render();
    announce('There is nothing to undo yet.', 'warning');
  }
}

function startNewGame(difficulty) {
  const level = parseDifficulty(difficulty);
  clearHintTimer();
  selected = null;
  dragged = null;
  currentHint = null;
  winDialogShown = false;
  game.newGame(level);
  closeDialog(elements.newGameDialog);
  closeDialog(elements.winDialog);
  render();
  announce(`New ${DIFFICULTIES[level].description} game. Tap a card, then tap its destination.`);
}

function openNewGameDialog() {
  const chosen = Number(elements.difficulty.value);
  for (const radio of elements.newGameForm.querySelectorAll('input[name="difficulty"]')) {
    radio.checked = Number(radio.value) === chosen;
  }
  elements.newGameWarning.hidden = game.state.moves === 0;
  showDialog(elements.newGameDialog);
}

function selectCard(columnIndex, cardIndex) {
  const sequence = game.getMovableSequence(columnIndex, cardIndex);
  if (!sequence) {
    announce('Choose a face-up card in an unbroken descending sequence.', 'warning');
    return;
  }

  if (selected?.columnIndex === columnIndex && selected.cardIndex === cardIndex) {
    selected = null;
    announce('Selection cleared.');
  } else {
    selected = { columnIndex, cardIndex };
    const card = game.state.tableau[columnIndex][cardIndex];
    const sequenceText = sequence.length > 1 ? ` and ${sequence.length - 1} cards below it` : '';
    announce(`Selected ${cardName(card)}${sequenceText}. Tap a destination column.`);
  }
  currentHint = null;
  clearHintTimer();
  render();
}

function showHint() {
  clearHintTimer();
  selected = null;
  const hint = game.getHint();
  currentHint = hint;
  render();

  if (!hint) {
    announce('No legal moves or deals are available. Undo a move or start a new game.', 'warning');
    return;
  }

  if (hint.type === 'deal') {
    announce('Hint: deal a new row from the stock.');
  } else {
    const card = game.state.tableau[hint.fromColumn][hint.cardIndex];
    announce(`Hint: move ${cardName(card)} from column ${hint.fromColumn + 1} to column ${hint.toColumn + 1}.`);
  }

  hintTimer = window.setTimeout(() => {
    currentHint = null;
    hintTimer = null;
    render();
  }, 3500);
}

function clearDragVisuals() {
  for (const element of elements.tableau.querySelectorAll('.is-dragging, .drag-over')) {
    element.classList.remove('is-dragging', 'drag-over');
  }
}

elements.tableau.addEventListener('click', (event) => {
  const cardElement = event.target.closest('.face-up[data-column]');
  if (cardElement && elements.tableau.contains(cardElement)) {
    const columnIndex = Number(cardElement.dataset.column);
    const cardIndex = Number(cardElement.dataset.index);

    if (selected && selected.columnIndex !== columnIndex) {
      if (game.canMove(selected.columnIndex, selected.cardIndex, columnIndex)) {
        attemptMove(selected.columnIndex, selected.cardIndex, columnIndex);
      } else if (game.getMovableSequence(columnIndex, cardIndex)) {
        selectCard(columnIndex, cardIndex);
      } else {
        announce('That destination is not one rank higher. Your selection is still active.', 'warning');
      }
      return;
    }

    selectCard(columnIndex, cardIndex);
    return;
  }

  const column = event.target.closest('.tableau-column');
  if (!column || !elements.tableau.contains(column)) return;
  const columnIndex = Number(column.dataset.column);
  if (selected) {
    attemptMove(selected.columnIndex, selected.cardIndex, columnIndex);
  } else if (game.state.tableau[columnIndex].length === 0) {
    announce('Select a card first, then tap the empty column.');
  }
});

elements.tableau.addEventListener('dragstart', (event) => {
  const cardElement = event.target.closest('.face-up[data-column]');
  if (!cardElement) return;
  const columnIndex = Number(cardElement.dataset.column);
  const cardIndex = Number(cardElement.dataset.index);
  if (!game.getMovableSequence(columnIndex, cardIndex)) {
    event.preventDefault();
    return;
  }

  dragged = { columnIndex, cardIndex };
  selected = dragged;
  currentHint = null;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', JSON.stringify(dragged));

  for (const card of cardElement.parentElement.querySelectorAll('.face-up')) {
    if (Number(card.dataset.index) >= cardIndex) {
      card.classList.add('is-dragging', 'is-selected');
    }
  }
});

elements.tableau.addEventListener('dragover', (event) => {
  if (!dragged) return;
  const column = event.target.closest('.tableau-column');
  if (!column) return;
  const toColumn = Number(column.dataset.column);
  if (!game.canMove(dragged.columnIndex, dragged.cardIndex, toColumn)) return;

  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  for (const other of elements.tableau.querySelectorAll('.drag-over')) {
    other.classList.remove('drag-over');
  }
  column.classList.add('drag-over');
});

elements.tableau.addEventListener('dragleave', (event) => {
  const column = event.target.closest('.tableau-column');
  if (column && !column.contains(event.relatedTarget)) column.classList.remove('drag-over');
});

elements.tableau.addEventListener('drop', (event) => {
  if (!dragged) return;
  const column = event.target.closest('.tableau-column');
  if (!column) return;
  event.preventDefault();
  const drag = dragged;
  dragged = null;
  clearDragVisuals();
  attemptMove(drag.columnIndex, drag.cardIndex, Number(column.dataset.column));
});

elements.tableau.addEventListener('dragend', () => {
  dragged = null;
  clearDragVisuals();
  render();
});

elements.stock.addEventListener('click', dealCards);
elements.undo.addEventListener('click', undoMove);
elements.hint.addEventListener('click', showHint);
elements.newGame.addEventListener('click', openNewGameDialog);
elements.help.addEventListener('click', () => showDialog(elements.helpDialog));
elements.closeHelp.addEventListener('click', () => closeDialog(elements.helpDialog));
elements.cancelNewGame.addEventListener('click', () => closeDialog(elements.newGameDialog));
elements.viewBoard.addEventListener('click', () => closeDialog(elements.winDialog));
elements.playAgain.addEventListener('click', () => startNewGame(game.state.difficulty));

elements.newGameForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(elements.newGameForm);
  startNewGame(data.get('difficulty'));
});

elements.difficulty.addEventListener('change', () => {
  const level = parseDifficulty(elements.difficulty.value);
  announce(`${DIFFICULTIES[level].label} selected. Tap New game to deal ${DIFFICULTIES[level].description}.`);
});

for (const dialog of [elements.newGameDialog, elements.helpDialog]) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog(dialog);
  });
}

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    undoMove();
    return;
  }
  if (event.key === 'Escape' && (selected || currentHint)) {
    selected = null;
    currentHint = null;
    clearHintTimer();
    render();
    announce('Selection cleared.');
  }
});

window.addEventListener('resize', scheduleLayout, { passive: true });
window.addEventListener('orientationchange', scheduleLayout, { passive: true });
window.visualViewport?.addEventListener('resize', scheduleLayout, { passive: true });

render();
