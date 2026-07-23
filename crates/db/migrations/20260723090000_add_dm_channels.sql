alter table channels
    alter column guild_id drop not null,
    alter column name drop not null,
    add column kind text not null default 'guild' check (kind in ('guild', 'dm')),
    add column dm_user_a uuid references users (id) on delete cascade,
    add column dm_user_b uuid references users (id) on delete cascade,
    add constraint channels_kind_shape check (
        (kind = 'guild' and guild_id is not null and name is not null
            and dm_user_a is null and dm_user_b is null)
        or
        (kind = 'dm' and guild_id is null and name is null
            and dm_user_a is not null and dm_user_b is not null and dm_user_a < dm_user_b)
    );

create unique index channels_dm_pair_idx on channels (dm_user_a, dm_user_b) where kind = 'dm';
