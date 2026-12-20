# Gauntlet + Airsoft moderation (Supabase)

One Supabase project (free plan) backs both games.

- **Player ID**: every player gets a 6-character ID the first time a game opens (anonymous Supabase sign-in, saved in the browser). Gauntlet shows it at the bottom of the menu.
- **Shared between games**: roles, bans and mutes. Banned in Gauntlet = banned in Airsoft, and the other way round. A mute is a voice chat mute in Airsoft; in Gauntlet it locks the chat helpers.
- **Roles**: owner (only one), admin (ban, mute, kick, level maker, admin panel), event staff (kick, load levels), level editor (load and make levels). Only the owner can give or take roles. The database enforces all of this, not just the pages.
- **Kicks** are sent live on the private Realtime channel `games-live` and are never saved.
- **staff.html** is the staff page: players table for staff, roles table for the owner only.
- The old admin code is gone: the admin panel opens only for the owner and admins.

## Adding Airsoft
Load supabase-js, sign in anonymously with the same `storageKey: 'gauntlet-auth'`, call `rpc('game_hello', {p_game: 'airsoft'})` on start and every minute, then:
- `ban` set: block the game and show the ban screen.
- `mute` set: turn off the player's voice chat.
- listen on the private channel `games-live` for broadcast event `mod`; `{type:'kick', code}` matching your code kicks the player, `{type:'check'}` re-runs `game_hello`.

## Making someone the owner
In the Supabase SQL editor: `select public.set_owner('PLAYERID');`

`setup.sql` is the full database setup and is safe to run again.

## Later additions (already run in Supabase)
- `v4-levels-reports.sql`: shared levels, player reports, the owner's ban list, and reasons being optional only for the owner.
- `v5-servers.sql`: the owner's server switches. Shut down closes every open copy of a game, restart reloads them, lock stops new games starting (the owner can still play), and the emergency nuke shuts down and locks both games at once. They're on the staff page, for the owner only.
