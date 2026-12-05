# Changelog

This project uses [Conventional Commits](https://www.conventionalcommits.org/) and the
changelog is maintained with [commitizen](https://commitizen-tools.github.io/commitizen/):

```powershell
uvx --from commitizen cz bump --yes     # bump version, update this file, tag
uvx --from commitizen cz changelog      # regenerate without bumping
```

## v1.4.0 (2026-12-05)

### Feat

- **sudoku**: highlight every cell holding the selected number

## v1.3.0 (2026-10-17)

### Feat

- **cards**: make the rank about half again as large
- **cards**: big rank and one large suit instead of pip patterns

## v1.2.0 (2026-10-17)

### Feat

- **sudoku**: one note per cell, drawn large
- **sudoku**: colour a lone note orange and a ruled-out note red
- **sudoku**: enlarge digits and lay notes out as a 3x3

## v1.1.0 (2026-10-01)

### Feat

- **cards**: playtest round two — motion, double-click, waste fan, restart

## v1.0.1 (2026-09-13)

### Fix

- **layout**: keep the board and the combo chip on a phone screen

## v1.0.0 (2026-09-13)

### Fix

- **games**: never let a hint lie, and give every refusal its own reason
- **engine**: keep a finished round finished, and let 2048 carry on

### Refactor

- **games**: route every action through one callable function

## v0.14.1 (2026-09-12)

### Fix

- **ui**: opt out of automatic dark mode

## v0.14.0 (2026-09-12)

### Feat

- **sudoku**: rule the 3x3 boxes with real lines

## v0.13.0 (2026-09-12)

### Feat

- **ui**: rebuild the home screen so it never scrolls

## v0.12.1 (2026-09-12)

### Feat

- **minesweeper**: classic fast controls — right-click to flag, and click a satisfied
  number to chord. Both accelerators; the mode switch still reaches everything.

### Fix

- show hint messages, record high scores, and unreverse 2048

## v0.12.0 (2026-09-12)

**Renamed to `katav-games`.** It is a game box, not a solitaire app — six games now, only
three of them card games. The site moved to <https://adamkatav.github.io/katav-games/>.
(The rename landed inside the commit below rather than its own; noted here so the record
is accurate.)

### Feat

- **minesweeper**: use the classic Beginner, Intermediate and Expert boards
- **sudoku**, **2048**, **minesweeper**: three new games on a shared grid engine
- **docs**: README rewritten for the TypeScript build

## v0.11.0 (2026-09-12)

### Feat

- **2048**: add 2048, with the score kept honest

## v0.10.0 (2026-09-12)

### Feat

- **sudoku**: add Sudoku with uniqueness-checked generation

## v0.9.0 (2026-09-12)

### Feat

- **minesweeper**: add Minesweeper on a new shared grid engine

## v0.8.2 (2026-09-12)

### Fix

- **layout**: resize the cards again as columns deepen

## v0.8.1 (2026-09-12)

### Fix

- **input**: allow placing a card on an empty column
- **build**: point cz version_files at package.json

## v0.8.0 (2026-09-12)

### BREAKING CHANGE

- the game is no longer a single hand-editable index.html.
It builds with Vite; index.html is now the entry point and the previous
file is kept at legacy/ for reference.

### Refactor

- rebuild on TypeScript and Vite around a game engine

## v0.7.1 (2026-09-12)

### Fix

- **spider**: point at the empty column that blocks a deal

## v0.7.0 (2026-09-12)

### Feat

- **freecell**: add FreeCell as the third game

## v0.6.0 (2026-09-12)

### Feat

- **ui**: crest app icon, and the high score in each game status bar

### Fix

- **layout**: compact the cards instead of letting the board scroll

## v0.5.0 (2026-09-12)

### Feat

- **input**: explain in Hebrew why a move was refused

## v0.4.0 (2026-09-12)

### Feat

- **ui**: show version and byline at the bottom left of the home screen

## v0.3.0 (2026-09-12)

### Feat

- **game**: column-clear reward, double-click up, kinder streak rule
- **cards**: extract the family crest as a standalone asset

### Fix

- **cards**: centre the crest on the card back

## v0.2.0 (2026-09-12)

### Feat

- **score**: break the combo streak when a hint is used

## v0.1.0 (2026-09-12)

First working version, published at <https://adamkatav.github.io/katav-games/>.

### Feat

- **klondike**: draw-one Klondike with unlimited redeals and an "אסוף הכל" auto-collect
- **spider**: Spider at one, two and four suits, with automatic set completion
- **input**: tap-to-select then tap-to-place, with drag as an alternative; nothing
  requires dragging, double-click, right-click or long-press
- **hint**: prioritised hint engine — it solves most Klondike deals unaided, so it
  suggests genuinely useful moves rather than merely legal ones
- **undo**: unlimited undo, restoring score and combo along with the board
- **score**: score derived from board state, with combo multipliers up to ×4, a rising
  arpeggio per combo level and a falling tone when a combo breaks
- **stars**: one-to-five star win rating from moves and time, with saved high scores
- **save**: autosave and resume, so closing mid-game loses nothing
- **cards**: classic red/black deck — correct pip layouts, illustrated court figures and
  the Katav family crest on the back, all embedded as base64 in a single file
- **a11y**: Hebrew RTL throughout, large jumbo indices in both top corners, board
  direction / card size / sound / target-marking settings
- **pwa**: installable as a full-screen app with no address bar or tabs

### Fix

- **score**: moving a card to a foundation and back, or joining and unjoining a
  same-suit run, no longer farms points
- **layout**: fan spacing no longer clips the rank off cards in long columns
- **layout**: fan spacing is fixed for a whole game instead of shifting after each move
- **layout**: board is centred and expands into spare height instead of stranding the
  cards at the top of a tall phone screen
- **anim**: starting a new game mid-deal no longer throws from stale animation timers
