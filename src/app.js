import { SUITS, SpiderGame, parseDifficulty } from './game.js';
import { loadGame, saveGame } from './storage.js';

const elements = {
  tableau: document.querySelector('#tableau'),
  tableauScroll: document.querySelector('#tableau-scroll'),
  score: document.querySelector('#score'),
  moves: document.querySelector('#moves'),
  completedCount: document.querySelector('#completed-count'),
  stockCount: document.querySelector('#stock-count'),
  message: document.querySelector('#message'),
  menuButton: document.querySelector('#menu-button'),
  menu: document.querySelector('#game-menu'),
  dealButton: document.querySelector('#deal-button'),
  menuUndo: document.querySelector('#menu-undo'),
  menuHint: document.querySelector('#menu-hint'),
  menuNewGame: document.querySelector('#menu-new-game'),
  menuHelp: document.querySelector('#menu-help'),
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
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let selected = null;
let dragged = null;
let currentHint = null;
let hintTimer = null;
let layoutFrame = null;
let winDialogShown = false;
let touchDrag = null;
let ignoreClick = false;
let dealAnimationIds = new Set();
let pageScrollLock = null;

const SUIT_NAMES = Object.freeze({
  spades: 'schoppen',
  hearts: 'harten',
  diamonds: 'ruiten',
  clubs: 'klaveren'
});
const RANK_NAMES = Object.freeze({ 1: 'aas', 11: 'boer', 12: 'vrouw', 13: 'heer' });
const SHORT_RANK_NAMES = Object.freeze({ 1: 'A', 11: 'B', 12: 'V', 13: 'H' });
const DIFFICULTY_NAMES = Object.freeze({ 1: '1 symbool', 2: '2 symbolen', 4: '4 symbolen' });

function shortRank(rank) {
  return SHORT_RANK_NAMES[rank] ?? String(rank);
}

function cardName(card) {
  return `${RANK_NAMES[card.rank] ?? card.rank} van ${SUIT_NAMES[card.suit]}`;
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

function openMenu() {
  elements.menu.hidden = false;
  elements.menuButton.setAttribute('aria-expanded', 'true');
  elements.menuButton.setAttribute('aria-label', 'Spelmenu sluiten');
  elements.menu.querySelector('.menu-item:not(:disabled)')?.focus();
}

function closeMenu(restoreFocus = false) {
  if (elements.menu.hidden) return;
  elements.menu.hidden = true;
  elements.menuButton.setAttribute('aria-expanded', 'false');
  elements.menuButton.setAttribute('aria-label', 'Spelmenu openen');
  if (restoreFocus) elements.menuButton.focus();
}

function clearHintTimer() {
  if (hintTimer !== null) {
    window.clearTimeout(hintTimer);
    hintTimer = null;
  }
}

function markDealCard(element, card, columnIndex) {
  if (!dealAnimationIds.has(card.id)) return;
  element.dataset.dealCard = 'true';
  element.dataset.dealOrder = String(columnIndex);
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
    markDealCard(back, card, columnIndex);
    return back;
  }

  const suit = SUITS[card.suit];
  const rank = shortRank(card.rank);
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
  markDealCard(button, card, columnIndex);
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
      `Kolom ${columnIndex + 1}, ${cards.length === 0 ? 'leeg' : `${cards.length} kaarten`}`
    );

    if (currentHint?.type === 'move') {
      if (currentHint.fromColumn === columnIndex) column.classList.add('hint-source');
      if (currentHint.toColumn === columnIndex) column.classList.add('hint-target');
    }

    if (cards.length === 0) {
      const empty = document.createElement('button');
      empty.type = 'button';
      empty.className = 'empty-slot';
      empty.textContent = '+';
      empty.setAttribute('aria-label', `Lege kolom ${columnIndex + 1}`);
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

    const cardHeight = Math.max(44, width * 1.4);
    const maximumHeight = compact ? 430 : 560;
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
    column.style.height = `${Math.max(compact ? 108 : 170, contentHeight)}px`;
  }
}

function scheduleLayout() {
  if (layoutFrame !== null) window.cancelAnimationFrame(layoutFrame);
  layoutFrame = window.requestAnimationFrame(layoutTableau);
}

function playDealAnimation(originRect) {
  const cards = [...elements.tableau.querySelectorAll('[data-deal-card="true"]')];
  dealAnimationIds.clear();
  if (reducedMotion.matches || cards.length === 0 || typeof cards[0].animate !== 'function') return;

  const origin = originRect?.width ? originRect : elements.menuButton.getBoundingClientRect();
  const originX = origin.left + origin.width / 2;
  const originY = origin.top + origin.height / 2;

  for (const card of cards) {
    const bounds = card.getBoundingClientRect();
    const deltaX = originX - (bounds.left + bounds.width / 2);
    const deltaY = originY - (bounds.top + bounds.height / 2);
    const order = Number(card.dataset.dealOrder || 0);
    const originalZ = card.style.zIndex;
    card.style.zIndex = String(400 + order);

    const animation = card.animate([
      {
        transform: `translate(${deltaX}px, ${deltaY}px) scale(0.72) rotate(-4deg)`,
        opacity: 0
      },
      {
        transform: 'translate(0, 0) scale(1) rotate(0deg)',
        opacity: 1
      }
    ], {
      duration: 300,
      delay: order * 55,
      easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)',
      fill: 'backwards'
    });

    animation.finished.then(() => {
      card.style.zIndex = originalZ;
    }, () => {
      card.style.zIndex = originalZ;
    });
    card.removeAttribute('data-deal-card');
    card.removeAttribute('data-deal-order');
  }
}

function renderStock() {
  const count = game.state.stock.length;
  elements.stockCount.textContent = count === 0 ? 'Geen delingen' : `${count} kaarten`;
  elements.dealButton.disabled = count === 0 || game.state.status === 'won';
  elements.dealButton.classList.toggle('hint-target', currentHint?.type === 'deal');
  elements.dealButton.setAttribute('aria-label', `Deel 10 kaarten, nog ${count} beschikbaar`);
}

function render() {
  elements.score.textContent = String(game.state.score);
  elements.moves.textContent = String(game.state.moves);
  elements.completedCount.textContent = `${game.state.completedRuns.length} / 8`;
  elements.menuUndo.disabled = !game.canUndo;
  elements.menuHint.disabled = game.state.status === 'won';
  renderStock();
  renderTableau();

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
    announce('Gefeliciteerd! Alle acht de reeksen zijn voltooid.', 'success');
  } else if (result.completedRuns > 0) {
    announce(`Reeks voltooid! Je kreeg ${result.completedRuns * 100} punten.`, 'success');
  } else if (result.flipped) {
    announce('Zet voltooid. Er is een nieuwe kaart vrijgekomen.');
  } else {
    announce('Zet voltooid. Kies een andere kaart of tik op Kaarten delen.');
  }
  saveGame(game);
  return true;
}

function dealCards() {
  const originRect = elements.dealButton.getBoundingClientRect();
  closeMenu();
  const dealtIds = game.state.stock.slice(-10).map((card) => card.id);
  const result = game.deal();
  if (!result.ok) {
    announce(result.reason, 'warning');
    return;
  }

  selected = null;
  currentHint = null;
  clearHintTimer();
  dealAnimationIds = new Set(dealtIds);
  render();
  window.requestAnimationFrame(() => playDealAnimation(originRect));
  if (result.won) {
    announce('Gefeliciteerd! Alle acht de reeksen zijn voltooid.', 'success');
  } else if (result.completedRuns > 0) {
    announce(`Nieuwe rij gedeeld. ${result.completedRuns * 100} bonuspunten!`, 'success');
  } else {
    announce('Nieuwe rij gedeeld. Er liggen tien nieuwe kaarten klaar.');
  }
  saveGame(game);
}

function undoMove() {
  closeMenu();
  clearTouchDrag();
  clearHintTimer();
  selected = null;
  currentHint = null;
  closeDialog(elements.winDialog);
  winDialogShown = false;

  if (game.undo()) {
    render();
    announce('Laatste zet ongedaan gemaakt. Dit kost 1 punt.');
    saveGame(game);
  } else {
    render();
    announce('Er is niets om ongedaan te maken.', 'warning');
  }
}

function startNewGame(difficulty) {
  const level = parseDifficulty(difficulty);
  closeMenu();
  clearTouchDrag();
  clearHintTimer();
  selected = null;
  dragged = null;
  currentHint = null;
  winDialogShown = false;
  game.newGame(level);
  closeDialog(elements.newGameDialog);
  closeDialog(elements.winDialog);
  render();
  announce(`Nieuw spel met ${DIFFICULTY_NAMES[level]}. Tik op een kaart of houd vast en sleep.`);
  saveGame(game);
}

function openNewGameDialog() {
  const chosen = game.state.difficulty;
  for (const radio of elements.newGameForm.querySelectorAll('input[name="difficulty"]')) {
    radio.checked = Number(radio.value) === chosen;
  }
  elements.newGameWarning.hidden = game.state.moves === 0;
  showDialog(elements.newGameDialog);
}

function selectCard(columnIndex, cardIndex) {
  const sequence = game.getMovableSequence(columnIndex, cardIndex);
  if (!sequence) {
    announce('Kies een losse open kaart of een aflopende reeks van hetzelfde symbool.', 'warning');
    return;
  }

  if (selected?.columnIndex === columnIndex && selected.cardIndex === cardIndex) {
    selected = null;
    announce('Selectie gewist.');
  } else {
    selected = { columnIndex, cardIndex };
    const card = game.state.tableau[columnIndex][cardIndex];
    const sequenceText = sequence.length > 1 ? ` en ${sequence.length - 1} kaarten eronder` : '';
    announce(`Geselecteerd: ${cardName(card)}${sequenceText}. Tik op een bestemmingskolom.`);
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
    announce('Geen geldige zetten of delingen beschikbaar. Maak een zet ongedaan of start een nieuw spel.', 'warning');
    return;
  }

  if (hint.type === 'deal') {
    announce('Tip: tik op Kaarten delen.');
  } else {
    const card = game.state.tableau[hint.fromColumn][hint.cardIndex];
    announce(`Tip: verplaats ${cardName(card)} van kolom ${hint.fromColumn + 1} naar kolom ${hint.toColumn + 1}.`);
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

function findTouch(touchList, identifier) {
  return Array.from(touchList).find((touch) => touch.identifier === identifier);
}

function preventPageDrag(event) {
  if (event.cancelable) event.preventDefault();
}

function lockPageForDrag() {
  if (pageScrollLock !== null) return;
  pageScrollLock = {
    x: window.scrollX,
    y: window.scrollY,
    bodyTop: document.body.style.top
  };
  document.documentElement.classList.add('is-card-dragging');
  document.body.classList.add('is-card-dragging');
  document.body.style.top = `-${pageScrollLock.y}px`;
  document.addEventListener('touchmove', preventPageDrag, { capture: true, passive: false });
}

function unlockPageFromDrag() {
  if (pageScrollLock === null) return;
  const { x, y, bodyTop } = pageScrollLock;
  document.removeEventListener('touchmove', preventPageDrag, true);
  document.documentElement.classList.remove('is-card-dragging');
  document.body.classList.remove('is-card-dragging');
  document.body.style.top = bodyTop;
  pageScrollLock = null;
  window.scrollTo(x, y);
}

function clearTouchDrag() {
  if (!touchDrag) {
    unlockPageFromDrag();
    return;
  }
  window.clearTimeout(touchDrag.timer);
  touchDrag.ghost?.remove();
  touchDrag = null;
  elements.tableauScroll.classList.remove('is-dragging');
  clearDragVisuals();
  unlockPageFromDrag();
}

function cancelTouchDrag() {
  if (!touchDrag) return;
  const wasActive = touchDrag.active;
  if (wasActive) suppressSyntheticClick();
  clearTouchDrag();
  if (wasActive) render();
}

function suppressSyntheticClick() {
  ignoreClick = true;
  window.setTimeout(() => {
    ignoreClick = false;
  }, 400);
}

function positionTouchGhost() {
  if (!touchDrag?.active || !touchDrag.ghost) return;
  touchDrag.ghost.style.left = `${touchDrag.x}px`;
  touchDrag.ghost.style.top = `${touchDrag.y}px`;
}

function updateTouchDropTarget() {
  if (!touchDrag?.active) return;
  for (const column of elements.tableau.querySelectorAll('.drag-over')) {
    column.classList.remove('drag-over');
  }
  touchDrag.toColumn = null;

  const target = document.elementFromPoint(touchDrag.x, touchDrag.y);
  const column = target?.closest('.tableau-column');
  if (!column || !elements.tableau.contains(column)) return;
  const toColumn = Number(column.dataset.column);
  if (!game.canMove(touchDrag.fromColumn, touchDrag.cardIndex, toColumn)) return;

  touchDrag.toColumn = toColumn;
  column.classList.add('drag-over');
}

function activateTouchDrag() {
  if (!touchDrag || touchDrag.active) return;
  const { fromColumn, cardIndex } = touchDrag;
  const sequence = game.getMovableSequence(fromColumn, cardIndex);
  const source = elements.tableau.querySelector(
    `.face-up[data-column="${fromColumn}"][data-index="${cardIndex}"]`
  );
  if (!sequence || !source) {
    clearTouchDrag();
    return;
  }

  const bounds = source.getBoundingClientRect();
  const ghost = source.cloneNode(true);
  ghost.classList.remove('is-selected', 'is-dragging');
  ghost.classList.add('drag-ghost');
  ghost.draggable = false;
  ghost.removeAttribute('data-column');
  ghost.removeAttribute('data-index');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.width = `${bounds.width}px`;
  ghost.style.height = `${bounds.height}px`;
  ghost.style.zIndex = '1000';

  if (sequence.length > 1) {
    const count = document.createElement('span');
    count.className = 'drag-count';
    count.textContent = String(sequence.length);
    ghost.append(count);
  }

  touchDrag.active = true;
  touchDrag.ghost = ghost;
  selected = { columnIndex: fromColumn, cardIndex };
  currentHint = null;
  clearHintTimer();
  lockPageForDrag();
  document.body.append(ghost);
  elements.tableauScroll.classList.add('is-dragging');

  for (const card of source.parentElement.querySelectorAll('.face-up')) {
    if (Number(card.dataset.index) >= cardIndex) {
      card.classList.add('is-dragging', 'is-selected');
    }
  }

  positionTouchGhost();
  announce(`Je sleept ${cardName(sequence[0])}. Laat los op een gemarkeerde kolom.`);
  navigator.vibrate?.(8);
  updateTouchDropTarget();
}

elements.tableau.addEventListener('touchstart', (event) => {
  if (touchDrag || event.touches.length !== 1 || game.state.status !== 'playing') return;
  const source = event.target.closest('.face-up[data-column]');
  if (!source || !elements.tableau.contains(source)) return;
  const fromColumn = Number(source.dataset.column);
  const cardIndex = Number(source.dataset.index);
  if (!game.getMovableSequence(fromColumn, cardIndex)) return;

  const touch = event.changedTouches[0];
  touchDrag = {
    identifier: touch.identifier,
    fromColumn,
    cardIndex,
    startX: touch.clientX,
    startY: touch.clientY,
    x: touch.clientX,
    y: touch.clientY,
    active: false,
    ghost: null,
    toColumn: null,
    timer: null
  };
  touchDrag.timer = window.setTimeout(activateTouchDrag, 260);
}, { passive: true });

elements.tableauScroll.addEventListener('touchmove', (event) => {
  if (!touchDrag) return;
  const touch = findTouch(event.touches, touchDrag.identifier);
  if (!touch) {
    const wasActive = touchDrag.active;
    clearTouchDrag();
    if (wasActive) render();
    return;
  }

  touchDrag.x = touch.clientX;
  touchDrag.y = touch.clientY;
  if (!touchDrag.active) {
    const distance = Math.hypot(
      touchDrag.x - touchDrag.startX,
      touchDrag.y - touchDrag.startY
    );
    if (distance > 12) clearTouchDrag();
    return;
  }

  event.preventDefault();
  positionTouchGhost();
  updateTouchDropTarget();
}, { passive: false });

elements.tableauScroll.addEventListener('touchend', (event) => {
  if (!touchDrag) return;
  const touch = findTouch(event.changedTouches, touchDrag.identifier);
  if (!touch) return;
  if (!touchDrag.active) {
    clearTouchDrag();
    return;
  }

  event.preventDefault();
  touchDrag.x = touch.clientX;
  touchDrag.y = touch.clientY;
  updateTouchDropTarget();
  const { fromColumn, cardIndex, toColumn } = touchDrag;
  suppressSyntheticClick();
  clearTouchDrag();

  if (toColumn !== null) {
    attemptMove(fromColumn, cardIndex, toColumn);
  } else {
    render();
    announce('Laat de kaart los op een gemarkeerde kolom of tik op een bestemming.', 'warning');
  }
}, { passive: false });

elements.tableauScroll.addEventListener('touchcancel', cancelTouchDrag);

elements.tableau.addEventListener('contextmenu', (event) => {
  if (touchDrag && event.target.closest('.face-up')) event.preventDefault();
});

document.addEventListener('click', (event) => {
  if (ignoreClick && event.target.closest?.('.tableau-scroll')) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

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
        announce('Die bestemming is niet één rang hoger. Je selectie blijft actief.', 'warning');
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
    announce('Kies eerst een kaart en tik daarna op de lege kolom.');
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

elements.menuButton.addEventListener('click', () => {
  if (elements.menu.hidden) {
    openMenu();
  } else {
    closeMenu(true);
  }
});
elements.dealButton.addEventListener('click', dealCards);
elements.menuUndo.addEventListener('click', () => {
  closeMenu(true);
  undoMove();
});
elements.menuHint.addEventListener('click', () => {
  closeMenu(true);
  showHint();
});
elements.menuNewGame.addEventListener('click', () => {
  closeMenu(true);
  openNewGameDialog();
});
elements.menuHelp.addEventListener('click', () => {
  closeMenu(true);
  showDialog(elements.helpDialog);
});
elements.closeHelp.addEventListener('click', () => closeDialog(elements.helpDialog));
elements.cancelNewGame.addEventListener('click', () => closeDialog(elements.newGameDialog));
elements.viewBoard.addEventListener('click', () => closeDialog(elements.winDialog));
elements.playAgain.addEventListener('click', () => startNewGame(game.state.difficulty));

elements.newGameForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(elements.newGameForm);
  startNewGame(data.get('difficulty'));
});

elements.menu.addEventListener('keydown', (event) => {
  const items = [...elements.menu.querySelectorAll('.menu-item:not(:disabled)')];
  const currentIndex = items.indexOf(document.activeElement);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (currentIndex + direction + items.length) % items.length;
    items[nextIndex]?.focus();
  } else if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeMenu(true);
  } else if (event.key === 'Tab') {
    closeMenu();
  }
});

document.addEventListener('click', (event) => {
  if (!elements.menu.hidden && !event.target.closest('.menu-wrap')) closeMenu();
});

for (const dialog of [elements.newGameDialog, elements.helpDialog]) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog(dialog);
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.menu.hidden) {
    closeMenu(true);
    return;
  }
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
    announce('Selectie gewist.');
  }
});

window.addEventListener('blur', cancelTouchDrag);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelTouchDrag();
    saveGame(game);
  }
});
window.addEventListener('pagehide', () => saveGame(game));
window.addEventListener('resize', scheduleLayout, { passive: true });
window.addEventListener('orientationchange', scheduleLayout, { passive: true });
window.visualViewport?.addEventListener('resize', scheduleLayout, { passive: true });

const restored = loadGame(game);
render();
saveGame(game);
if (restored) announce('Je opgeslagen spel is hersteld.');
