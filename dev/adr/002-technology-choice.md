# ADR 002: a static page, TypeScript and Vite, no UI framework

**Status**: accepted
**Date**: 2026-11-29

## Context

Playculator is used on a phone at the game table. It has no server role: the games are data that ship with it, and the scores belong to the people at the table. It should be reachable by a link, keep working where the network is poor, and still build from a plain checkout years from now.

The first version was plain JavaScript with no build step. By then it had a data model (game configurations from three sources, stored sessions, standings with tiebreakers) and a few hundred lines of DOM code passing loosely shaped objects between them.

## Decision

A static web page: TypeScript compiled by Vite, no UI framework, no runtime code dependencies. Tests run in Vitest, with happy-dom for the interface. Biome formats and lints, pnpm manages dependencies, mise pins Node and pnpm, and CI takes its versions from `mise.toml`. Deployment is a build of static files on GitHub Pages.

## Rationale

Everything the app needs, the browser already does. One view is shown at a time and is rebuilt from the state on each change; a framework would be more code than it removes, and it is the dependency most likely to ship a breaking major before the repo is next opened.

Types earn the build step on the data model: a game as written in a file and a game after validation are different things, and so are a score as typed and a score as a number. The type checker keeps them apart. Vite is the smallest current tool that serves the build, and Vitest shares its configuration.

## Alternatives considered

**Staying with plain JavaScript and no build.** Simple to serve, nothing to install. It gave up type checking on exactly the parts that had grown, and it forced hand-maintained file lists for the service worker and the deploy script, which drift silently.

**A UI framework (React, Svelte, Lit).** Its value is managing change across a large component tree, which this app does not have.

## Consequences

No installed code is in the runtime path; every code dependency is a build or test tool, replaceable without touching app code. The fonts are the one exception, and they are files, not code (ADR 008 [visual design]). Asset names carry content hashes, which is why the service worker's file list has to be generated (ADR 004 [offline]).
