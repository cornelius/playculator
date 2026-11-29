# ADR 006: finished rounds are kept, not cleared

**Status**: accepted
**Date**: 2026-11-29

## Context

Starting a new round used to clear the score sheet after a browser confirm dialog. The dialog interrupts the game, and a mistaken confirm loses the scores for good.

## Decision

"New round" moves the current scores into the session's `history`, newest first, with an id and the time it was finished, and starts an empty sheet with the same players. It is disabled while nothing has been entered, so empty rounds are never kept. History is per game.

An earlier round opens read-only. "Edit" makes it editable in place; changes are saved as they are typed. "Delete round" removes it at once and offers an undo for a few seconds instead of asking first.

## Rationale

When nothing is lost, nothing needs confirming. The same holds for deleting a round: an undo costs the player nothing on the common path, where a dialog costs a tap every time.

The history is an optional field on the session, which the stored shape allows without a new version (ADR 005 [stored state]). Rounds are validated one by one on read, and a bad round is dropped without taking the others or the session with it.

## Consequences

The stored state grows with every round played. A round is a few hundred bytes, far from any `localStorage` quota that matters for years of games.

A round keeps its own player list, so changing players later does not rewrite history.
