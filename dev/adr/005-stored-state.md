# ADR 005: what is kept between visits, and how it is read back

**Status**: accepted, amended by ADR 007 [bundled games only] (no custom games)
**Date**: 2026-11-29

## Context

A game is scored over a while, and the phone is put down in between. Reloading, closing the tab or a phone killing the browser must not lose the scores. There is no server, so the browser keeps them.

## Decision

The whole state, last player names, one session per game (players, scores as typed, tiebreak values) and the custom games as written in the editor, is one JSON value in `localStorage` under `playculator:v1`, written after every change.

On read, every field is checked. A session that fails a check is dropped and the others are kept; a value that is not an object at all gives an empty state. Custom games are kept as written and validated by `normalizeGame` wherever they are used, so an invalid one is skipped rather than shown.

A change to the shape that older data does not satisfy bumps the version in the key. There are no migrations.

## Rationale

Stored data outlives the code that wrote it, and anything can end up in `localStorage`. Dropping a bad session costs one game's scores; opening on a value the views cannot render costs the app.

Keeping scores as the strings that were typed means a half-entered value (`-`, `1,`) survives a reload exactly as it was.

## Alternatives considered

**IndexedDB.** Asynchronous machinery built for databases; for one small value it would make every open wait on a transaction.

**Migrations between versions.** Code that runs almost never, which is the code that rots unnoticed, to save scores that are rarely worth more than the game they belong to.

## Consequences

The key is a contract with future code: the shape under `playculator:v1` may grow optional fields, and anything else needs `v2`.
