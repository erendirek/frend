alter table channels
    drop constraint channels_kind_check,
    drop constraint channels_kind_shape;

alter table channels
    add constraint channels_kind_check check (kind in ('guild', 'dm', 'voice')),
    add constraint channels_kind_shape check (
        (kind = 'guild' and guild_id is not null and name is not null
            and dm_user_a is null and dm_user_b is null)
        or
        (kind = 'dm' and guild_id is null and name is null
            and dm_user_a is not null and dm_user_b is not null and dm_user_a < dm_user_b)
        or
        (kind = 'voice' and guild_id is not null and name is not null
            and dm_user_a is null and dm_user_b is null)
    );
