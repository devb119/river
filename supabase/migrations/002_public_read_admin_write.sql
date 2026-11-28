begin;

-- Keep RLS enabled. The read RPC is the only browser-facing read path.
revoke all privileges on table public.club_members, public.players, public.sessions,
  public.session_results, public.player_observations, public.application_settings
  from public, anon, authenticated;

drop policy own_membership on public.club_members;
drop policy member_read on public.players;
drop policy member_read on public.sessions;
drop policy member_read on public.session_results;
drop policy member_read on public.player_observations;
drop policy member_read on public.application_settings;

revoke all on function public.club_role() from public, anon, authenticated;

-- This fixed projection intentionally publishes player identities and session results.
-- Private fields are returned only after checking the caller's authenticated UUID.
create or replace function public.read_club() returns jsonb
language sql stable security definer set search_path = '' as $$
  with access as (
    select exists (
      select 1 from public.club_members
      where user_id = (select auth.uid()) and role = 'admin'
    ) as is_admin
  )
  select jsonb_build_object(
    'role', case when access.is_admin then 'admin' else 'guest' end,
    'revision', case when access.is_admin then cfg.revision end,
    'club', jsonb_build_object(
      'version', 1,
      'settings', (
        case when access.is_admin then cfg.configuration else jsonb_build_object(
          'theme', coalesce(cfg.configuration->'theme', '"dark"'::jsonb),
          'tolerance', coalesce(cfg.configuration->'tolerance', '0.0001'::jsonb),
          'range', jsonb_strip_nulls(jsonb_build_object(
            'preset', coalesce(cfg.configuration#>'{range,preset}', '"all"'::jsonb),
            'from', cfg.configuration#>'{range,from}',
            'to', cfg.configuration#>'{range,to}'
          ))
        ) end
      ) || jsonb_build_object('name', cfg.club_name, 'logo', cfg.club_logo, 'unit', cfg.display_currency),
      'players', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'nickname', p.nickname, 'avatar', p.avatar_url, 'color', p.accent_color,
          'notes', case when access.is_admin then p.notes else '' end,
          'observations', case when access.is_admin then coalesce((
            select jsonb_object_agg(o.observation_type, o.content)
            from public.player_observations o where o.player_id = p.id
          ), '{}'::jsonb) else '{}'::jsonb end
        ) order by p.name)
        from public.players p
      ), '[]'::jsonb),
      'sessions', coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id', s.id, 'date', s.session_date, 'order', s.session_order,
          'notes', case when access.is_admin then s.notes else '' end,
          'source', case when access.is_admin then s.source end,
          'results', coalesce((
            select jsonb_object_agg(r.player_id, r.profit_loss)
            from public.session_results r where r.session_id = s.id
          ), '{}'::jsonb),
          'resultNotes', case when access.is_admin then (
            select jsonb_object_agg(r.player_id, r.notes)
            from public.session_results r where r.session_id = s.id and r.notes is not null
          ) end
        )) order by s.session_date, s.session_order, s.id)
        from public.sessions s
      ), '[]'::jsonb)
    )
  )
  from public.application_settings cfg cross join access
  where cfg.id
$$;

revoke all on function public.read_club() from public, anon, authenticated;
grant execute on function public.read_club() to anon, authenticated;

-- The original write RPC checks the authenticated UUID and the admin membership
-- before any write, and uses the existing transaction and revision guard.
revoke all on function public.write_club(jsonb, integer) from public, anon, authenticated;
grant execute on function public.write_club(jsonb, integer) to authenticated;

commit;
