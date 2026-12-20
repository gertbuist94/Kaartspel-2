# Kaartspel

A dependency-free Spider Solitaire game built with HTML, CSS, and JavaScript, with a Dutch user interface. All ten tableau columns fit on screen without horizontal scrolling. It includes compact mobile cards, a single game menu, tap-to-move controls, touch-and-hold dragging, desktop drag-and-drop, a staggered deal animation, three difficulty levels, scoring, hints, and unlimited undo.

## Play locally

```sh
npm start
```

Open `http://127.0.0.1:8000` in a browser. The server binds to loopback only. There is no build step and no package installation is required.

## Rules

- Use 104 cards: 54 in the initial tableau and 50 in the stock, with ten columns and eight completed runs needed to win.
- Complete eight king-to-ace sequences in a single suit. Completed sequences leave the tableau automatically.
- Place a single face-up card on a card exactly one rank higher, regardless of suit, or in an empty column.
- Move a group only when it is a continuous descending sequence of one suit. Mixed-suit cards must be moved one at a time.
- Any movable card or valid sequence may fill an empty column. Fill every empty column before dealing from the stock.
- The stock provides five deals of ten cards, one face-up card per column.
- Start at 500 points. Moves, deals, and undo each cost 1 point; each completed sequence awards 100 points. The Moves counter includes undos.

## Controls

Use the visible **Kaarten delen** button to deal. Open **☰** for Undo, Hint, New game, and How to play. On touch devices, tap a card and then its destination, or touch and hold a card briefly and drag it to a highlighted column. Page scrolling is locked during an active card drag and restored afterward. Desktop supports drag-and-drop and Ctrl/⌘ + Z for undo. Deal animates the ten new cards in sequence and respects the device's reduced-motion setting.

## Autosave

The game saves automatically to browser `localStorage` under `kaartspel-spider-save-v1`. The current game and the 20 most recent undo states are restored on the next visit. No data is sent to a server. Clearing site data removes the save, and the game continues in memory if browser storage is unavailable.

## Rule references

- [Spider (solitaire) — setup, tableau, stock, and scoring](https://en.wikipedia.org/wiki/Spider_(solitaire))
- [Microsoft Spider Solitaire — same-suit group movement and undo scoring](https://en.wikipedia.org/wiki/Microsoft_Spider_Solitaire)

## Verify

```sh
npm test
npm run check
```

The tests use Node's built-in test runner. The project has no runtime or development dependencies.
