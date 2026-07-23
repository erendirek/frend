create table friendships (
    id uuid primary key default gen_random_uuid(),
    user_lo uuid not null references users (id) on delete cascade,
    user_hi uuid not null references users (id) on delete cascade,
    status text not null check (status in ('pending', 'accepted', 'blocked')),
    requested_by uuid not null references users (id) on delete cascade,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint friendships_pair_order check (user_lo < user_hi),
    constraint friendships_requested_by_is_participant
        check (requested_by = user_lo or requested_by = user_hi)
);

create unique index friendships_pair_idx on friendships (user_lo, user_hi);
create index friendships_requested_by_idx on friendships (requested_by);
