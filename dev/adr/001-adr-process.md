# ADR 001: how decisions are recorded here

**Status**: accepted
**Date**: 2026-11-29

## Context

What the code does is in the code; why it does it that way usually is not.

## Decision

Decisions live in `dev/adr/`, one per file, numbered and slugged (`002-technology-choice.md`). Each carries a status line, a date, and the sections Context, Decision, Rationale, and where they earn their place, Alternatives considered and Consequences.

A decision earns a record when the artefact cannot tell you: a rule the code has to obey and could not have guessed at. Where files sit does not qualify; the tree says that.

Prose refers to a record as `ADR 003 [deployment]`, number and slug together.

## Consequences

A record is immutable once accepted. When a decision changes, a new record supersedes it and the old one gets a pointer in its status line. A narrow change may be recorded inside the ADR it amends, as a dated pointer in the status line plus a dated section.
