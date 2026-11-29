# Playculator

Configurable score calculator for board and card games – built for phones at the game table, deployable as a static site on GitHub Pages.

First supported game: **Faraway** (8 region cards scored in order 8 → 1, sanctuaries, ties broken by the lowest card number sum).

## Features

- Score sheet with live totals, ranking and winner highlight
- Built-in floating number pad (no system keyboard), collapsible; player names stay visible while scrolling
- Player names and games in progress are stored locally in the browser
- Create your own games in the app (form or JSON import/export)
- Works offline (service worker) and can be added to the home screen
- No build step, no dependencies

## Run locally

```sh
python3 -m http.server 8000
# http://localhost:8000
```

Tests (Node ≥ 20):

```sh
node --test
```

## Adding a game

Add a JSON file to `games/` and list it in `games/index.json`:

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

| Field | Meaning |
| --- | --- |
| `winner` | `highest` (default) or `lowest` |
| `categories[].multiplier` | Factor applied to the entered value (default 1, negative subtracts) |
| `categories[].allowNegative` | Offer a keyboard with a minus sign |
| `categories[].hint` | Explanation shown while entering the value |
| `tiebreaker` | Optional extra value that only decides ties |

## Deploying to GitHub Pages

The site is published from the `gh-pages` branch:

- `.github/workflows/pages.yml` runs the tests and deploys `main` to the root of `gh-pages` on every push.
- `.github/workflows/preview.yml` deploys every pull request to `gh-pages/pr-preview/pr-<number>/` and posts
  the preview link as a comment on the PR. The preview is removed when the PR is closed.

One-time setup, after the first workflow run has created the `gh-pages` branch:
**Settings → Pages → Build and deployment → Source: "Deploy from a branch"**, branch `gh-pages`, folder `/ (root)`.

## License

Playculator is released under the MIT License. See [LICENSE](LICENSE) for the full text.

## Disclaimer

Playculator is an unofficial, fan-made tool. It is not affiliated with, sponsored or endorsed by any game publisher.
Faraway is a game by Johannes Goupy and Corentin Lebrat, published by Catch Up Games. Game names are trademarks of their
respective owners and are used here only to identify which game a score sheet is for. Playculator contains no artwork,
card data or rule text from these games – you need the original game to play.
