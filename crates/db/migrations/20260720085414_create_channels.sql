create table channels (
    id uuid primary key default gen_random_uuid(),
    guild_id uuid not null references guilds (id) on delete cascade,
    name text not null,
    created_at timestamptz not null default now(),
    unique (guild_id, name)
);

create index channels_guild_id_idx on channels (guild_id);
