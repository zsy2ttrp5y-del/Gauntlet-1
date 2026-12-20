-- v4: shared levels, player reports, owner ban list, reasons, presence. Safe to run more than once.

create table if not exists public.levels (
  id bigint generated always as identity primary key,
  game text not null default 'airsoft' check (game in ('gauntlet','airsoft')),
  name text not null check (char_length(name) between 1 and 60),
  data jsonb not null,
  made_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  game text not null check (game in ('gauntlet','airsoft')),
  reporter uuid references auth.users(id) on delete set null,
  target uuid references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table public.levels  enable row level security;
alter table public.reports enable row level security;
revoke insert, update, delete, truncate on public.levels, public.reports from anon, authenticated;
revoke select on public.levels, public.reports from anon, authenticated;

-- reason needed for staff, optional for the owner
create or replace function public.need_reason(p_reason text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(public.my_role(),'') <> 'owner' and coalesce(trim(p_reason),'') = '' then raise exception 'Please put why'; end if;
end $$;

create or replace function public.staff_ban(p_code text, p_days numeric default null, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not public.has_perm('ban') then raise exception 'Only the owner and admins can ban'; end if;
  perform public.need_reason(p_reason);
  t := public.check_target(p_code);
  insert into public.bans(user_id, until, reason, by_user)
  values (t, case when p_days is null or p_days <= 0 then null else now() + make_interval(secs => (p_days*86400)::int) end, nullif(left(trim(p_reason), 200),''), auth.uid())
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, by_user = excluded.by_user, created_at = now();
end $$;

create or replace function public.staff_mute(p_code text, p_days numeric default null, p_reason text default null) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not public.has_perm('mute') then raise exception 'Only the owner and admins can mute'; end if;
  perform public.need_reason(p_reason);
  t := public.check_target(p_code);
  insert into public.mutes(user_id, until, reason, by_user)
  values (t, case when p_days is null or p_days <= 0 then null else now() + make_interval(secs => (p_days*86400)::int) end, nullif(left(trim(p_reason), 200),''), auth.uid())
  on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, by_user = excluded.by_user, created_at = now();
end $$;

-- ---------- owner: everyone banned ----------
create or replace function public.owner_bans() returns table(code text, until timestamptz, reason text, by_code text, by_role text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can see the ban list'; end if;
  return query select p.code, b.until, b.reason, bp.code, bs.role, b.created_at
    from public.bans b join public.players p on p.id = b.user_id
    left join public.players bp on bp.id = b.by_user
    left join public.staff bs on bs.user_id = b.by_user
    where b.until is null or b.until > now()
    order by b.created_at desc;
end $$;

-- p_until null = forever
create or replace function public.owner_set_ban_until(p_code text, p_until timestamptz) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can change bans'; end if;
  update public.bans set until = p_until where user_id = public.player_by_code(p_code);
  if not found then raise exception 'That player is not banned'; end if;
end $$;

-- ---------- levels ----------
create or replace function public.level_list(p_game text) returns table(id bigint, name text, by_code text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('levels_load') then raise exception 'Only staff with level access can see levels'; end if;
  return query select l.id, l.name, p.code, l.created_at from public.levels l left join public.players p on p.id = l.made_by
    where l.game = public.game_ok(p_game) order by l.created_at desc limit 200;
end $$;

create or replace function public.level_get(p_id bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d jsonb;
begin
  if not public.has_perm('levels_load') then raise exception 'Only staff with level access can load levels'; end if;
  select data into d from public.levels where id = p_id;
  if d is null then raise exception 'That level is gone'; end if;
  return d;
end $$;

create or replace function public.level_save(p_game text, p_name text, p_data jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare i bigint;
begin
  if not public.has_perm('levels_make') then raise exception 'Only level editors can save levels'; end if;
  if octet_length(p_data::text) > 300000 then raise exception 'That level is too big to save'; end if;
  insert into public.levels(game, name, data, made_by) values (public.game_ok(p_game), left(trim(p_name),60), p_data, auth.uid()) returning id into i;
  return i;
end $$;

create or replace function public.level_delete(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('levels_make') then raise exception 'Only level editors can delete levels'; end if;
  delete from public.levels where id = p_id;
end $$;

-- ---------- reports (anyone can send, only the owner can read) ----------
create or replace function public.report_player(p_game text, p_code text, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  t := public.player_by_code(p_code);
  if t is null then raise exception 'No player has the ID %', upper(trim(p_code)); end if;
  if t = auth.uid() then raise exception 'You cannot report yourself'; end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'Please say what happened'; end if;
  if (select count(*) from public.reports where reporter = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You have sent a lot of reports. Try again later'; end if;
  insert into public.reports(game, reporter, target, reason) values (public.game_ok(p_game), auth.uid(), t, left(trim(p_reason),300));
end $$;

create or replace function public.owner_reports() returns table(id bigint, game text, target_code text, reporter_code text, reason text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can see reports'; end if;
  return query select r.id, r.game, tp.code, rp.code, r.reason, r.created_at from public.reports r
    left join public.players tp on tp.id = r.target left join public.players rp on rp.id = r.reporter
    order by r.created_at desc limit 200;
end $$;

create or replace function public.owner_report_done(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can clear reports'; end if;
  delete from public.reports where id = p_id;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.owner_bans(), public.owner_set_ban_until(text,timestamptz), public.level_list(text), public.level_get(bigint),
  public.level_save(text,text,jsonb), public.level_delete(bigint), public.report_player(text,text,text), public.owner_reports(),
  public.owner_report_done(bigint), public.staff_ban(text,numeric,text), public.staff_mute(text,numeric,text) to authenticated;
revoke execute on function public.need_reason(text) from authenticated;

-- ---------- who's online (Realtime presence on games-live, nothing saved) ----------
drop policy if exists "games live presence read" on realtime.messages;
create policy "games live presence read" on realtime.messages for select to authenticated
  using (realtime.topic() = 'games-live' and realtime.messages.extension = 'presence');
drop policy if exists "games live presence track" on realtime.messages;
create policy "games live presence track" on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'games-live' and realtime.messages.extension = 'presence');
