# Kaartspel

A dependency-free Spider Solitaire game built with HTML, CSS, and JavaScript. It includes a simplified iPhone layout with one swipeable row of cards, tap-to-move controls, touch-and-hold dragging, desktop drag-and-drop, three difficulty levels, scoring, hints, and unlimited undo.

## Play locally

```sh
npm start
```

Open `http://127.0.0.1:8000` in a browser. The server binds to loopback only. There is no build step and no package installation is required.

## Rules

- Complete eight king-to-ace sequences in a single suit.
- Place a face-up card or descending sequence on a card exactly one rank higher, or in an empty column.
- Sequences being moved may contain mixed suits; completed sequences must be one suit.
- Fill every empty column before dealing a new row from the stock.
- Start at 500 points. Moves and deals cost 1 point, and each completed sequence awards 100 points.

On iPhone and other touch devices, swipe the tableau horizontally to see all ten columns. Tap a card and then tap its destination, or touch and hold a card briefly and drag it to a highlighted column. Dragging near either edge scrolls the row automatically. On desktop, drag a card or use the same tap-to-move controls. Use **Undo** or Ctrl/⌘ + Z to reverse a move.

## Verify

```sh
npm test
npm run check
```

The tests use Node's built-in test runner. The project has no runtime or development dependencies.
