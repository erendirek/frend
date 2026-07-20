create table guild_members (
    guild_id uuid not null references guilds (id) on delete cascade,
    user_id uuid not null references users (id) on delete cascade,
    role text not null check (role in ('owner', 'member')),
    joined_at timestamptz not null default now(),
    primary key (guild_id, user_id)
);

create index guild_members_user_id_idx on guild_members (user_id);
