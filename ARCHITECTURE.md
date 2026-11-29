# Architecture

| Layer | Directory | Owns | May import |
|---|---|---|---|
| Scoring | `src/core` | The game format, validation, totals, standings | nothing outside itself |
| Interface | `src/ui` | The DOM, routing, the number pad, the bundled games, what is kept between visits | `src/core` |
| Offline | `src/sw` | The service worker | nothing; built separately by `vite.config.ts` |
| Games | `games/` | One JSON file per bundled game | (data) |

`src/main.ts` loads the stylesheet and calls `start()`.

## Scoring

`normalizeGame` turns a game file into a `Game` or a list of errors; nothing else in the app trusts a configuration that has not passed through it. Scores are kept as the strings the players typed, keyed by category id, and only `parseValue` turns them into numbers, so a half-typed value like `-` or `1,` never loses what was entered.

`standings` ranks in player order. Equal totals go to the tiebreaker if the game has one; players still equal share a rank.

## Interface

`app.ts` is a hash router (`#/`, `#/setup/<id>`, `#/play/<id>`, `#/round/<id>/<round>`) over views that each rebuild `#app` from the state. The current round and earlier rounds share one score table, editable or read-only; finished rounds stay in the session's history (ADR 006 [round history]). The state is one `State` value from `storage.ts`, written back after every change.

`keypad.ts` is the number pad. Score inputs are `inputmode="none"`, and the pad acts on `pointerdown` with the default prevented, so focus stays in the input and a touch device never opens its own keyboard.

`games.ts` bundles every file in `games/` at build time; there is no index to keep in step, and no other source of games (ADR 007 [bundled games only]).

`style.css` carries the look (ADR 008 [visual design]); the fonts come from `@fontsource` and are bundled like any other asset.

## Offline

`src/sw/sw.ts` is network-first and is compiled by a plugin in `vite.config.ts`, which injects the list of built files and a cache version derived from it (ADR 004 [offline]). It has its own `tsconfig.json`, because the DOM and WebWorker type libraries conflict in one program.
