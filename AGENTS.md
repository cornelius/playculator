# Working in this repository

Playculator, a configurable score calculator for board and card games, built for phones at the game table. A static page with no server: games ship as JSON files, everything the players enter stays in the browser.

## Commands

```
make install                    # pinned toolchain (mise) and dependencies (pnpm)
make dev                        # dev server on http://localhost:5173
make test                       # vitest, whole suite
make lint                       # biome check + tsc for the app and the service worker
make build                      # typecheck, then production build into dist/
make preview                    # serve the production build
```

`make lint` and `make test` must both pass before a commit.

## Docs map

| File | Answers |
|---|---|
| `README.md` | What this is, how to run it, how to add a game |
| `ARCHITECTURE.md` | Where code goes, what each layer owns, what may import what |
| `dev/adr/` | Why the project looks the way it does |

## Conventions

- **`src/core` imports nothing outside itself.** No DOM, no storage, no Vite. It is what the scoring tests run against.
- **Nothing in `src/ui` touches the DOM at import time.** `start()` in `src/ui/app.ts` does all of it and returns a function that stops the app, so tests can mount it.
- **Stored state is read defensively.** `src/ui/storage.ts` checks every field and drops what fails rather than repairing it. A change to the stored shape bumps the key version (ADR 005 [stored state]).
- **No hand-written absolute URLs.** The build uses a relative base so one build works at the site root and under a PR preview path (ADR 003 [deployment]). Static files go in `public/` and are referenced relatively.
- **The service worker's precache list is generated** by the plugin in `vite.config.ts`. Never list files in `src/sw/sw.ts`.
- **Code is English and source is ASCII.** Every non-ASCII symbol the interface shows lives in `src/ui/glyphs.ts` as an escape; use those rather than typing a symbol into a string. `make lint` fails on any non-ASCII character in `src/`, `games/`, `public/` or `index.html` (`scripts/check-ascii.ts`). Prose in Markdown is not affected.
- **Rationale goes in an ADR or the commit body, not in a comment.** A comment states a constraint the code cannot show, and points at the ADR when there is one.
- **Third-party GitHub Actions are pinned to a commit SHA** with the tag in a comment.
- Prose lines are not wrapped; one paragraph is one line.

## Commits and pull requests

- No link to an agent session in a commit message, pull request title or description.
- No "Generated with" statement, no `Co-Authored-By` trailer for an AI, and no other AI attribution in commits or pull requests.

## Tests

Unit tests sit beside the code as `*.test.ts`. `src/core/scoring.test.ts` covers scoring and the game format, `src/ui/games.test.ts` checks every file in `games/` is a valid game, `src/ui/storage.test.ts` the stored-state checks, and `src/ui/app.test.ts` drives the real interface under happy-dom through setup, scoring, round history and the link for suggesting a game.

Layout is checked by screenshotting `make preview` with headless Chrome at a phone width, not by reasoning about the CSS. Headless Chrome will not lay out narrower than 500px, so put the page in a 390px iframe.
