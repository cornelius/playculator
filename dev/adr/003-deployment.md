# ADR 003: deployed through a gh-pages branch, with a preview per pull request

**Status**: accepted
**Date**: 2026-11-29

## Context

Changes to an app used on a phone are best judged on a phone, before they are merged. GitHub Pages can publish either the artifact of a workflow run or the contents of a branch.

## Decision

Production is built from `main` and pushed to the root of the `gh-pages` branch. Each pull request from this repository is built and pushed to `pr-preview/pr-<number>/` on the same branch, the link is posted on the pull request, and closing the pull request removes it. Pages serves the branch.

The build uses a relative base (`./`), so one build works at either path. A preview stores its state under its own key, `playculator:v1:preview:pr-<number>`, and shows a badge linking to its pull request; the repository URL reaches the build as `VITE_REPO_URL`.

## Rationale

A Pages artifact deploy replaces the whole site, so it has no room for a preview beside production. A branch can hold both.

Previews share an origin with production, and with it `localStorage` and `CacheStorage`. Without a separate key, trying out a pull request would read and overwrite the scores of a game in progress on the live site. The badge is there so nobody keeps score in a preview by mistake.

## Alternatives considered

**The official artifact deploy** (`actions/deploy-pages`): no build output in a branch and narrower permissions, but no previews.

**A separate preview host** such as Cloudflare Pages: previews built in, at the price of a second service and its credentials for a small app.

## Consequences

Workflows need `contents: write`, which is why every third-party action is pinned to a commit SHA. Pull requests from forks get no preview, because their token cannot push. Anything that names a path absolutely, in HTML, CSS or code, breaks under a preview path.
