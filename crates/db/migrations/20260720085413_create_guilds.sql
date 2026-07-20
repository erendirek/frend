create table guilds (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    owner_id uuid not null references users (id) on delete cascade,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
