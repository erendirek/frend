create table messages (
    id uuid primary key default gen_random_uuid(),
    channel_id uuid not null references channels (id) on delete cascade,
    user_id uuid not null references users (id) on delete cascade,
    content text not null,
    created_at timestamptz not null default now()
);

create index messages_channel_id_created_at_idx on messages (channel_id, created_at desc);
