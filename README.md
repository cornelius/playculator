# Playculator

Configurable score calculator for board and card games, built for phones at the game table, deployable as a static site on GitHub Pages.

Supported games:

- **Faraway**: 8 region cards scored from 8 down to 1, sanctuaries, ties broken by the lowest card number sum.
- **Ora et Labora**: goods, economic value, and one row per settlement.
- **Planet Unknown**: rows and columns, resources, lifepods, meteorites, civ cards and objectives, plus moon stations and meteorites for the Supermoon expansion.

## Features

- Score sheet with live totals, ranking and winner highlight
- Finished rounds are kept per game and can be viewed, corrected or deleted
- Built-in floating number pad (no system keyboard), collapsible; player names stay visible while scrolling
- Player names and games in progress are stored locally in the browser
- Works offline (service worker) and can be added to the home screen
- No server; no runtime code dependencies, only the bundled fonts

## Run locally

Node and pnpm versions are pinned with [mise](https://mise.jdx.dev/):

```sh
make install   # mise install + pnpm install
make dev        # http://localhost:5173
```

`make` lists the other targets: `test`, `lint`, `build`, `preview`.

## Adding a game

Games ship with the app; there is no editor in it. To ask for a game, use the [issue form](../../issues/new?template=new-game.yml) (the start screen links to it). To add one, put a JSON file in `games/`; every file there ships with the app:

```json
{
  "id": "my-game",
  "name": "My Game",
  "description": "Optional note shown above the score sheet",
  "minPlayers": 2,
  "maxPlayers": 5,
  "winner": "highest",
  "categories": [
    { "id": "gold", "label": "Gold", "multiplier": 3, "hint": "3 points per coin" },
    { "id": "penalties", "label": "Penalties", "multiplier": -1 },
    { "id": "bonus", "label": "Bonus", "allowNegative": true }
  ],
  "tiebreaker": { "label": "Money left", "winner": "highest" }
}
```

| Field                        | Meaning                                                             |
| ---------------------------- | ------------------------------------------------------------------- |
| `winner`                     | `highest` (default) or `lowest`                                     |
| `categories[].multiplier`    | Factor applied to the entered value (default 1, negative subtracts) |
| `categories[].allowNegative` | Offer a keyboard with a minus sign                                  |
| `categories[].allowDecimal`  | Offer a decimal comma on the keypad                                 |
| `categories[].hint`          | Explanation shown while entering the value                          |
| `tiebreaker`                 | Optional extra value that only decides ties                         |

## Deploying to GitHub Pages

The site is published from the `gh-pages` branch:

- `.github/workflows/pages.yml` runs lint and tests, builds, and deploys `main` to the root of `gh-pages` on every push.
- `.github/workflows/preview.yml` deploys every pull request to `gh-pages/pr-preview/pr-<number>/` and posts the preview link as a comment on the PR. The preview is removed when the PR is closed.

One-time setup, after the first workflow run has created the `gh-pages` branch:
**Settings > Pages > Build and deployment > Source: "Deploy from a branch"**, branch `gh-pages`, folder `/ (root)`.

## License

Playculator is released under the MIT License. See [LICENSE](LICENSE) for the full text.

## Disclaimer

Playculator is an unofficial, fan-made tool. It is not affiliated with, sponsored or endorsed by any game publisher. Faraway is a game by Johannes Goupy and Corentin Lebrat, published by Catch Up Games. Ora et Labora is a game by Uwe Rosenberg, published by Lookout Games. Planet Unknown is a game by Ryan Lambert and Adam Rehberg, published by Adam's Apple Games. Game names are trademarks of their respective owners and are used here only to identify which game a score sheet is for. Playculator contains no artwork, card data or rule text from these games; you need the original game to play.
