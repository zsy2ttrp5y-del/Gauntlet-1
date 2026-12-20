-- v5: server switches for the owner (shut down, restart, lock, emergency nuke).
-- Neither game has real servers yet: "shut down" closes every open copy of the game,
-- "restart" reloads them, and "lock" stops anyone new from starting a game (the owner still can).
create table if not exists public.server_state(
  game text primary key check (game in ('gauntlet','airsoft')),
  locked boolean not null default false,
  shutdown_at timestamptz,
  restart_at timestamptz,
  changed_at timestamptz not null default now(),
  changed_by uuid
);
insert into public.server_state(game) values ('gauntlet'),('airsoft') on conflict do nothing;
alter table public.server_state enable row level security;
revoke all on public.server_state from anon, authenticated;

create or replace function public.game_hello(p_game text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); g text := public.game_ok(p_game); c text; r text; b record; m record; hb boolean; hm boolean; sv record; tries int := 0;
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
  select locked, shutdown_at, restart_at into sv from public.server_state where game = g;
  return jsonb_build_object(
    'now', now(),
    'server', jsonb_build_object('locked', coalesce(sv.locked,false), 'shutdown_at', sv.shutdown_at, 'restart_at', sv.restart_at),
    'game', g, 'code', c, 'role', r, 'perms', public.perms_of(r),
    'ban',  case when not hb then null else jsonb_build_object('until', b.until, 'reason', b.reason) end,
    'mute', case when not hm then null else jsonb_build_object('until', m.until, 'reason', m.reason) end);
end $$;

-- p_game: 'gauntlet', 'airsoft' or 'all'. p_action: shutdown, restart, lock, unlock, nuke.
-- nuke = shut down and lock both games at once.
create or replace function public.owner_server(p_game text, p_action text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can control servers'; end if;
  if p_action = 'nuke' then p_game := 'all'; end if;
  if p_game <> 'all' then perform public.game_ok(p_game); end if;
  update public.server_state s set
    shutdown_at = case when p_action in ('shutdown','nuke') then now() else s.shutdown_at end,
    restart_at  = case when p_action = 'restart' then now() else s.restart_at end,
    locked      = case when p_action in ('lock','nuke') then true when p_action = 'unlock' then false else s.locked end,
    changed_at = now(), changed_by = auth.uid()
  where p_game = 'all' or s.game = p_game;
  if p_action not in ('shutdown','restart','lock','unlock','nuke') then raise exception 'Unknown server action'; end if;
  return (select jsonb_object_agg(game, jsonb_build_object('locked', locked, 'shutdown_at', shutdown_at, 'restart_at', restart_at)) from public.server_state);
end $$;

create or replace function public.owner_server_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can see servers'; end if;
  return (select jsonb_object_agg(game, jsonb_build_object('locked', locked, 'shutdown_at', shutdown_at, 'restart_at', restart_at)) from public.server_state);
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.game_hello(text), public.owner_server(text,text), public.owner_server_state() to authenticated;
