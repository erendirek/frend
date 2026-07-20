# Contributing

## Branching

- `main` is protected: no direct pushes. Every change comes via a PR.
- Every unit of work on its own branch:
  - `feat/<scope>-<summary>` — new feature (e.g. `feat/auth-jwt-refresh`)
  - `fix/<scope>-<summary>` — bug fix
  - `chore/...`, `docs/...`, `test/...`, `refactor/...`
- Branch off current `main`; keep branches small and focused.

## Commit messages — Conventional Commits

```
feat: add voice channel join
fix: race condition in refresh token rotation
test: guild membership integration tests
docs: update roadmap Phase 3
chore: bump sqlx version
```

## Pull Requests

- PR description: what, why, how it was tested.
- CI (`fmt`, `clippy`, Rust tests, web lint/test/build) must be **green**.
- At least one review (for a solo repo: self-review + green CI).
- Delete the branch after merge.

## Testing (TDD required)

- Failing test first, then code: **red → green → refactor**.
- Every feature/fix ships with its tests. No PR merges without tests.
- Locally, mirror CI with `just check`.

## Code style

- Rust: `cargo fmt` + `clippy` (warnings = errors). Domain logic stays pure in `crates/domain`.
- TS: repo linter/formatter rules; types are generated from OpenAPI (don't hand-write them).

## Language

- **All content in this repository is written in English** — code, comments, docs, commit
  messages, and PR descriptions. (This includes README, CLAUDE.md, ADRs, etc.)
