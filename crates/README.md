# crates/

Shared Rust libraries (Cargo workspace lib crates).

- `domain/` — `frend-domain`: entity/DTO/error/port definitions. Pure business rules, no I/O.
- `db/` — `frend-db`: sqlx implementations of the `frend-domain` ports + migrations.
