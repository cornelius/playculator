# ADR 007: games ship with the app, there is no game editor

**Status**: accepted
**Date**: 2026-11-29

## Context

The app had an editor for custom games, a form with a JSON import, and "Use as template" to copy a bundled game. The games that are actually played are added to `games/` in the repository, and a game made on one phone stays on that phone.

## Decision

Every game is a file in `games/`. The editor, its routes and "Use as template" are gone. The start screen links to an issue form (`.github/ISSUE_TEMPLATE/new-game.yml`) that asks for what a game file needs: name, number of players, who wins, the rows of the sheet and the tiebreaker. The link is built from `VITE_REPO_URL`, which `.env` sets for local builds and the workflows set for deployed ones; without a repository URL there is no link.

Stored state no longer has `customGames`. A value written by an older version still has the field; it is ignored on read, and what remains has the same shape, so the key stays `playculator:v1` (ADR 005 [stored state]).

## Rationale

A game file in the repository is tested (`src/ui/games.test.ts`), reaches every phone, and is reviewed once. The editor was the largest view in the app and the one least used.

An issue form rather than a pull request: a pull request template cannot ask questions, and writing the JSON is not something to ask of a player.

## Consequences

Adding a game takes a release. Custom games stored by an older version are not shown any more.
