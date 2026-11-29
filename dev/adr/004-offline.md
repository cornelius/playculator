# ADR 004: offline through a network-first service worker

**Status**: accepted
**Date**: 2026-11-29

## Context

Game tables are often where the network is weak. The app should open and work without one once it has been visited, and can be added to the home screen.

## Decision

A service worker precaches the built files on install and answers every same-origin GET from the network first, falling back to its cache only when the fetch fails. Successful responses refresh the cache.

The list of files to precache and the cache version are computed at build time by a plugin in `vite.config.ts` from the files the build emitted, and injected into the compiled worker. The worker is registered only in production builds.

Cache names start with `playculator:<registration scope>:`. On activate the worker deletes only caches with its own prefix and a different version, plus the caches of the first version (`playculator-v<n>`).

## Rationale

Network-first means an online user always gets the latest version; cache-first would keep users on old code until they found a way to force a reload, for an app small enough that the network cost does not matter.

Built asset names carry content hashes, so any list written into the source is wrong after the next build, and the failure only shows when someone is offline.

`CacheStorage` is per origin. The live site and every PR preview share one (ADR 003 [deployment]), and so does every other project site under the same `github.io` host; deleting by prefix alone would let one wipe the others.

## Consequences

After a deploy, a client picks up the new worker on its next visit, and with it a new cache; the old one is deleted on activation.
