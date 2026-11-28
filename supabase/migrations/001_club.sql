begin;
create table public.club_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('member','admin'))
);
create table public.players (
  id text primary key,
  name text not null check (length(trim(name))>0),
  nickname text not null default '',
  avatar_url text not null default '',
  accent_color text not null check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index players_name_unique on public.players (lower(trim(name)));
create table public.sessions (
  id text primary key,
  session_date date not null,
  session_order integer not null check (session_order>=0),
  notes text not null default '',
  source jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index session_chronology on public.sessions (session_date,session_order,id);
create table public.session_results (
  id bigint generated always as identity primary key,
  session_id text not null references public.sessions(id) on delete cascade,
  player_id text not null references public.players(id) on delete cascade,
  profit_loss numeric not null check (profit_loss not in ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric)),
  notes text,
  unique (session_id,player_id)
);
create index results_by_player on public.session_results (player_id,session_id);
create table public.player_observations (
  id bigint generated always as identity primary key,
  player_id text not null references public.players(id) on delete cascade,
  observation_type text not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (player_id,observation_type)
);
create table public.application_settings (
  id boolean primary key default true check (id),
  club_name text not null default 'The River' check (length(trim(club_name))>0),
  club_logo text not null default '',
  display_currency text not null default '',
  configuration jsonb not null default '{"theme":"dark","tolerance":0.0001,"range":{"preset":"all"}}',
  revision integer not null default 0
);
insert into public.application_settings default values;

create function public.club_role() returns text language sql stable security invoker set search_path='' as $$
  select role from public.club_members where user_id=(select auth.uid())
$$;
revoke all on function public.club_role() from public, anon;
grant execute on function public.club_role() to authenticated;
alter table public.club_members enable row level security;
create policy own_membership on public.club_members for select to authenticated using (user_id=(select auth.uid()));

do $$
declare table_name text;
begin
  foreach table_name in array array['players','sessions','session_results','player_observations','application_settings'] loop
    execute format('alter table public.%I enable row level security',table_name);
    execute format('create policy member_read on public.%I for select to authenticated using ((select public.club_role()) is not null)',table_name);
  end loop;
end $$;
revoke all on public.club_members,public.players,public.sessions,public.session_results,public.player_observations,public.application_settings from anon, authenticated;
grant select on public.club_members,public.players,public.sessions,public.session_results,public.player_observations,public.application_settings to authenticated;

create function public.read_club() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'role', public.club_role(),
    'revision', cfg.revision,
    'club', jsonb_build_object(
      'version',1,
      'settings',cfg.configuration || jsonb_build_object('name',cfg.club_name,'logo',cfg.club_logo,'unit',cfg.display_currency),
      'players',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'nickname',p.nickname,'avatar',p.avatar_url,'color',p.accent_color,'notes',p.notes,
        'observations',coalesce((select jsonb_object_agg(o.observation_type,o.content) from public.player_observations o where o.player_id=p.id),'{}'::jsonb)) order by p.name) from public.players p),'[]'::jsonb),
      'sessions',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',s.id,'date',s.session_date,'order',s.session_order,'notes',s.notes,'source',s.source,
        'results',coalesce((select jsonb_object_agg(r.player_id,r.profit_loss) from public.session_results r where r.session_id=s.id),'{}'::jsonb),
        'resultNotes',(select jsonb_object_agg(r.player_id,r.notes) from public.session_results r where r.session_id=s.id and r.notes is not null))) order by s.session_date,s.session_order,s.id) from public.sessions s),'[]'::jsonb)
    )
  ) from public.application_settings cfg where cfg.id
$$;
revoke all on function public.read_club() from public, anon;
grant execute on function public.read_club() to authenticated;

create function public.write_club(payload jsonb, expected_revision integer) returns integer language plpgsql security definer set search_path='' as $$
declare
  next_revision integer;
  p jsonb;
  s jsonb;
  cfg jsonb := payload->'settings';
begin
  if not exists (select 1 from public.club_members where user_id=auth.uid() and role='admin') then
    raise exception 'Administrator access is required' using errcode='42501';
  end if;
  if payload->>'version' is distinct from '1' or jsonb_typeof(payload->'players') is distinct from 'array' or jsonb_typeof(payload->'sessions') is distinct from 'array'
      or jsonb_typeof(cfg) is distinct from 'object' or cfg->>'theme' not in ('dark','light') or (cfg->>'tolerance')::numeric < 0 then
    raise exception 'Invalid club data';
  end if;
  update public.application_settings set revision=revision+1, club_name=cfg->>'name', club_logo=cfg->>'logo',
    display_currency=cfg->>'unit',configuration=cfg-'name'-'logo'-'unit' where id and revision=expected_revision returning revision into next_revision;
  if next_revision is null then raise exception 'The club changed in another window. Refresh and try again.' using errcode='40001'; end if;

  delete from public.players old_player where not exists (select 1 from jsonb_array_elements(payload->'players') j where j->>'id'=old_player.id);
  insert into public.players(id,name,nickname,avatar_url,accent_color,notes)
    select j->>'id',j->>'name',j->>'nickname',j->>'avatar',j->>'color',j->>'notes' from jsonb_array_elements(payload->'players') j
    on conflict(id) do update set name=excluded.name,nickname=excluded.nickname,avatar_url=excluded.avatar_url,
      accent_color=excluded.accent_color,notes=excluded.notes,updated_at=now()
    where (players.name,players.nickname,players.avatar_url,players.accent_color,players.notes)
      is distinct from (excluded.name,excluded.nickname,excluded.avatar_url,excluded.accent_color,excluded.notes);
  delete from public.sessions s where not exists (select 1 from jsonb_array_elements(payload->'sessions') j where j->>'id'=s.id);
  insert into public.sessions(id,session_date,session_order,notes,source)
    select j->>'id',(j->>'date')::date,(j->>'order')::integer,j->>'notes',j->'source' from jsonb_array_elements(payload->'sessions') j
    on conflict(id) do update set session_date=excluded.session_date,session_order=excluded.session_order,
      notes=excluded.notes,source=excluded.source,updated_at=now()
    where (sessions.session_date,sessions.session_order,sessions.notes,sessions.source)
      is distinct from (excluded.session_date,excluded.session_order,excluded.notes,excluded.source);
  for s in select * from jsonb_array_elements(payload->'sessions') loop
    delete from public.session_results where session_id=s->>'id' and not (s->'results' ? player_id);
    insert into public.session_results(session_id,player_id,profit_loss,notes)
      select s->>'id',key,value::numeric,s->'resultNotes'->>key from jsonb_each_text(s->'results')
      on conflict(session_id,player_id) do update set profit_loss=excluded.profit_loss,notes=excluded.notes
      where (session_results.profit_loss,session_results.notes) is distinct from (excluded.profit_loss,excluded.notes);
  end loop;
  for p in select * from jsonb_array_elements(payload->'players') loop
    delete from public.player_observations where player_id=p->>'id' and not (p->'observations' ? observation_type);
    insert into public.player_observations(player_id,observation_type,content)
      select p->>'id',key,value from jsonb_each_text(p->'observations')
      on conflict(player_id,observation_type) do update set content=excluded.content,updated_at=now()
      where player_observations.content is distinct from excluded.content;
  end loop;
  return next_revision;
end $$;
revoke all on function public.write_club(jsonb,integer) from public,anon;
grant execute on function public.write_club(jsonb,integer) to authenticated;
commit;

