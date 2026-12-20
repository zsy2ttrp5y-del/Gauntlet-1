-- v6: the owner's limit on how many game servers can run at once (used by the DigitalOcean script later).
create table if not exists public.server_config(
  id boolean primary key default true check (id),
  max_servers int not null default 10 check (max_servers between 0 and 100),
  changed_at timestamptz not null default now()
);
insert into public.server_config(id) values (true) on conflict do nothing;
alter table public.server_config enable row level security;
revoke all on public.server_config from anon, authenticated;

create or replace function public.owner_server_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can see servers'; end if;
  return (select jsonb_object_agg(game, jsonb_build_object('locked', locked, 'shutdown_at', shutdown_at, 'restart_at', restart_at)) from public.server_state)
    || jsonb_build_object('max_servers', (select max_servers from public.server_config where id));
end $$;

create or replace function public.owner_set_max_servers(p_max int) returns int language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('roles') then raise exception 'Only the owner can change the server limit'; end if;
  if p_max is null or p_max < 0 or p_max > 100 then raise exception 'Pick a number from 0 to 100'; end if;
  update public.server_config set max_servers = p_max, changed_at = now() where id;
  return p_max;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.owner_server_state(), public.owner_set_max_servers(int) to authenticated;
