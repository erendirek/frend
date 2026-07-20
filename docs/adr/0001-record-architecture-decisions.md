# 1. Record architecture decisions (ADR)

Date: 2026-07-17

## Status

Accepted.

## Context

Significant technical decisions were made via an interview. To keep the rationale for
those decisions from being lost over time, and to let newcomers find answers to "why is it
like this?", we need a lightweight recording mechanism.

## Decision

We record significant architectural/technical decisions as **ADRs** (Architecture Decision
Records) under `docs/adr/` as numbered Markdown files. Each ADR contains: context, decision,
and consequences. If a decision changes, a new ADR "supersedes" the old one (the old one is
not deleted).

## Consequences

- Decision rationale stays traceable.
- Requires a small writing discipline; a new file per significant decision.
