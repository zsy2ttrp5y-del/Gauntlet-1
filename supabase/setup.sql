-- Gauntlet + Airsoft: owner / staff roles, bans and mutes. Safe to run more than once.
-- One player ID, one role, one ban and one (voice chat) mute per player, shared by BOTH games:
-- banned or muted in one game = banned or muted in the other.

create table if not exists public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists public.player_games (
  user_id uuid references auth.users(id) on delete cascade,
  game text not null check (game in ('gauntlet','airsoft')),
  last_seen timestamptz not null default now(),
  primary key (user_id, game)
);
create table if not exists public.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','event_staff','level_editor')),
  note text,
  granted_at timestamptz not null default now()
);
create unique index if not exists staff_one_owner on public.staff ((true)) where role = 'owner';
create table if not exists public.bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  until timestamptz,            -- null = forever
  reason text,
  by_user uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.mutes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  until timestamptz,
  reason text,
  by_user uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.players enable row level security;
alter table public.player_games enable row level security;
alter table public.staff   enable row level security;
alter table public.bans    enable row level security;
alter table public.mutes   enable row level security;

-- Nobody writes to these tables directly. All changes go through the checked functions below.
revoke insert, update, delete, truncate on public.players, public.player_games, public.staff, public.bans, public.mutes from anon, authenticated;

drop policy if exists "read own player row" on public.players;
create policy "read own player row" on public.players for select to authenticated using (id = auth.uid());
drop policy if exists "read own games" on public.player_games;
create policy "read own games" on public.player_games for select to authenticated using (user_id = auth.uid());
drop policy if exists "read own role" on public.staff;
create policy "read own role" on public.staff for select to authenticated using (user_id = auth.uid());
drop policy if exists "read own ban" on public.bans;
create policy "read own ban" on public.bans for select to authenticated using (user_id = auth.uid());
drop policy if exists "read own mute" on public.mutes;
create policy "read own mute" on public.mutes for select to authenticated using (user_id = auth.uid());

-- ---------- helpers ----------
create or replace function public.role_rank(r text) returns int language sql immutable set search_path = '' as $$
  select case r when 'owner' then 4 when 'admin' then 3 when 'event_staff' then 2 when 'level_editor' then 1 else 0 end
$$;

create or replace function public.game_ok(g text) returns text language plpgsql immutable set search_path = '' as $$
begin
  if g in ('gauntlet','airsoft') then return g; end if;
  raise exception 'Unknown game %', g;
end $$;

create or replace function public.my_role() returns text language sql stable security definer set search_path = '' as $$
  select role from public.staff where user_id = auth.uid()
$$;

create or replace function public.perms_of(r text) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'roles', r = 'owner',
    'ban',  r in ('owner','admin'),
    'mute', r in ('owner','admin'),
    'kick', r in ('owner','admin','event_staff'),
    'levels_load', r in ('owner','admin','event_staff','level_editor'),
    'levels_make', r in ('owner','admin','level_editor'),
    'admin_panel', r in ('owner','admin'))
$$;

-- What the signed-in player's role may do (same in both games).
create or replace function public.has_perm(p text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((public.perms_of(public.my_role()) ->> p)::boolean, false)
$$;

create or replace function public.player_by_code(p_code text) returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.players where code = upper(trim(p_code))
$$;

-- ---------- for every player (each game calls this with its own name) ----------
create or replace function public.game_hello(p_game text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); g text := public.game_ok(p_game); c text; r text; b record; m record; hb boolean; hm boolean; tries int := 0;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select code into c from public.players where id = uid;
  if c is null then
    loop
      c := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random()*32)::int, 1), '') from generate_series(1,6));
      begin
        insert into public.players(id, code) values (uid, c);
        exit;
      exception when unique_violation then
        tries := tries + 1; if tries > 20 then raise; end if;
        select code into c from public.players where id = uid; if c is not null then exit; end if;
      end;
    end loop;
  else
    update public.players set last_seen = now() where id = uid;
  end if;
  insert into public.player_games(user_id, game) values (uid, g)
    on conflict (user_id, game) do update set last_seen = now();
  select role into r from public.staff where user_id = uid;
  select until, reason into b from public.bans  where user_id = uid and (until is null or until > now()); hb := found;
  select until, reason into m from public.mutes where user_id = uid and (until is null or until > now()); hm := found;
  return jsonb_build_object(
    'game', g, 'code', c, 'role', r, 'perms', public.perms_of(r),
    'ban',  case when not hb then null else jsonb_build_object('until', b.until, 'reason', b.reason) end,
    'mute', case when not hm then null else jsonb_build_object('until', m.until, 'reason', m.reason) end);
end $$;

-- ---------- for staff ----------
create or replace function public.staff_players(p_search text default null) returns table(code text, role text, banned_until timestamptz, banned boolean, ban_reason text, muted_until timestamptz, muted boolean, mute_reason text, last_seen timestamptz, games text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_perm('kick') or public.has_perm('ban') or public.has_perm('mute')) then raise exception 'not allowed'; end if;
  return query
    select p.code, s.role,
      b.until, (b.user_id is not null and (b.until is null or b.until > now())), b.reason,
      m.until, (m.user_id is not null and (m.until is null or m.until > now())), m.reason,
      p.last_seen,
      (select string_agg(pg.game, ', ' order by pg.game) from public.player_games pg where pg.user_id = p.id)
    from public.players p
    left join public.staff s on s.user_id = p.id
    left join public.bans b on b.user_id = p.id
    left join public.mutes m on m.user_id = p.id
    where p_search is null or p_search = '' or p.code like upper(trim(p_search)) || '%'
    order by p.last_seen desc limit 200;
end $$;

create or replace function public.check_target(p_code text) returns uuid language plpgsql stable security definer set search_path = '' as $$
declare t uuid;
begin
  t := public.player_by_code(p_code);
  if t is null then raise exception 'No player has the ID %', upper(trim(p_code)); end if;
  if t = auth.uid() then raise exception 'You cannot do that to yourself'; end if;
  if public.role_rank((select role from public.staff where user_id = t)) >= public.role_rank(public.my_role()) then
    raise exception 'That player has a staff role at your level or higher'; end if;
  return t;
end $$;

create or replace function public.staff_ban(p_code text, p_days numeric default null, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not public.has_perm('ban') then raise exception 'Only the owner and admins can ban'; end if;
  t := public.check_target(p_code);
  insert into public.bans(user_id, until, reason, by_user)
  values (t, case when p_days is null or p_days <= 0 then null else now() + make_interval(secs => (p_days*86400)::int) end, left(p_reason, 200), auth.uid())
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, by_user = excluded.by_user, created_at = now();
end $$;

create or replace function public.staff_unban(p_code text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('ban') then raise exception 'Only the owner and admins can unban'; end if;
  delete from public.bans where user_id = public.player_by_code(p_code);
end $$;

create or replace function public.staff_mute(p_code text, p_days numeric default null, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not public.has_perm('mute') then raise exception 'Only the owner and admins can mute'; end if;
  t := public.check_target(p_code);
  insert into public.mutes(user_id, until, reason, by_user)
  values (t, case when p_days is null or p_days <= 0 then null else now() + make_interval(secs => (p_days*86400)::int) end, left(p_reason, 200), auth.uid())
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, by_user = excluded.by_user, created_at = now();
end $$;

create or replace function public.staff_unmute(p_code text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('mute') then raise exception 'Only the owner and admins can unmute'; end if;
  delete from public.mutes where user_id = public.player_by_code(p_code);
end $$;

-- ---------- owner only ----------
create or replace function public.owner_list_roles() returns table(code text, role text, note text, granted_at timestamptz, last_seen timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can see roles'; end if;
  return query select p.code, s.role, s.note, s.granted_at, p.last_seen
    from public.staff s join public.players p on p.id = s.user_id
    order by public.role_rank(s.role) desc, s.granted_at;
end $$;

create or replace function public.owner_set_role(p_code text, p_role text, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can give roles'; end if;
  t := public.player_by_code(p_code);
  if t is null then raise exception 'No player has the ID %', upper(trim(p_code)); end if;
  if t = auth.uid() then raise exception 'You cannot change your own owner role here'; end if;
  if p_role is null or p_role = '' or p_role = 'none' then
    delete from public.staff where user_id = t;
  elsif p_role in ('admin','event_staff','level_editor') then
    insert into public.staff(user_id, role, note) values (t, p_role, left(p_note, 60))
    on conflict (user_id) do update set role = excluded.role, note = coalesce(excluded.note, public.staff.note), granted_at = now();
  else
    raise exception 'Unknown role %', p_role;
  end if;
end $$;

-- Run by hand in the SQL editor only: makes the player with this ID the owner.
create or replace function public.set_owner(p_code text) returns text language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  t := public.player_by_code(p_code);
  if t is null then raise exception 'No player has the ID %', upper(trim(p_code)); end if;
  delete from public.staff where role = 'owner';
  insert into public.staff(user_id, role, note) values (t, 'owner', 'Owner')
  on conflict (user_id) do update set role = 'owner', note = 'Owner', granted_at = now();
  delete from public.bans where user_id = t; delete from public.mutes where user_id = t;
  return 'Owner is now ' || upper(trim(p_code));
end $$;

-- Who may call what.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.game_hello(text), public.staff_players(text), public.staff_ban(text,numeric,text), public.staff_unban(text),
  public.staff_mute(text,numeric,text), public.staff_unmute(text), public.owner_list_roles(), public.owner_set_role(text,text,text),
  public.has_perm(text), public.my_role(), public.role_rank(text), public.perms_of(text), public.game_ok(text) to authenticated;
revoke execute on function public.set_owner(text), public.player_by_code(text), public.check_target(text) from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------- live kicks (Realtime broadcast, nothing saved) ----------
-- Private channel "games-live", used by both games: everyone signed in can listen; only owner, admins and event staff can send.
drop policy if exists "games live listen" on realtime.messages;
create policy "games live listen" on realtime.messages for select to authenticated
  using (realtime.topic() = 'games-live' and realtime.messages.extension = 'broadcast');
drop policy if exists "games live kick" on realtime.messages;
create policy "games live kick" on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'games-live' and realtime.messages.extension = 'broadcast' and public.has_perm('kick'));
