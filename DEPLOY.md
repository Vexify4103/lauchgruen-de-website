# Deploy

This app is the always-on public site. It no longer hosts the Quizshow or
Socket.IO; the live quiz app lives in `../Quizz`.

## Required Environment Variables

```txt
TWITCH_CLIENT_ID
TWITCH_CLIENT_SECRET
TWITCH_LINK_REDIRECT_URI=https://lauchgruen.de/api/twitch/callback
DISCORD_CLIENT_ID
DISCORD_CLIENT_SECRET
AUTH_SECRET
AUTH_URL=https://lauchgruen.de
NEXTAUTH_URL=https://lauchgruen.de
AUTH_COOKIE_DOMAIN=.lauchgruen.de
TOURNAMENT_APPLICATIONS_FILE=./data/tournament-applications.json
TOURNAMENT_ADMIN_TOKEN=
NEXT_PUBLIC_RIOT_AUTH_URL=
```

Register the Discord app callback:

```txt
https://lauchgruen.de/api/auth/callback/discord
```

Register the Twitch app callback:

```txt
https://lauchgruen.de/api/twitch/callback
```

## Fixed streamer smurf accounts

The fixed OBS overlays can follow multiple Riot accounts per streamer. Add
comma-separated Riot IDs; matching PUUIDs are optional because the app resolves
and stores them in MongoDB on first use:

```txt
LAUCHGRUEN_OBS_ALT_RIOT_IDS=
LAUCHGRUEN_OBS_ALT_RIOT_PUUIDS=
HIPPOKRATE_OBS_ALT_RIOT_IDS=
HIPPOKRATE_OBS_ALT_RIOT_PUUIDS=
NACHTDIENST_OBS_ALT_RIOT_IDS=
NACHTDIENST_OBS_ALT_RIOT_PUUIDS=
AKUMA_OBS_ALT_RIOT_IDS=
AKUMA_OBS_ALT_RIOT_PUUIDS=
N4CHT4R4_OBS_ALT_RIOT_IDS=
N4CHT4R4_OBS_ALT_RIOT_PUUIDS=
XZAIREN_OBS_ALT_RIOT_IDS=
XZAIREN_OBS_ALT_RIOT_PUUIDS=
```

xZairen's overlay (`https://lauchgruen.de/obs/xzairen`, Akali ninja theme with
CS/min) uses `RIOT_API_KEY_OBS_XZAIREN` and follows `Zairen#LeBla`. Like
every streamer overlay, it stays visible while he is offline and hides only while
his stream runs in another category than League of Legends; `?test` keeps it
visible. `?style=ninja-ko` shows Korean labels, `?style=akali` the
simpler first design.

His HUD frame (`https://lauchgruen.de/obs/xzairen/hud`) is a full-screen
1920 x 1080 browser source that draws purple Akali smoke around the League HUD
and the minimap. It uses no game or stream data and is always visible, so it
belongs in his in-game OBS scene only. The purple line also runs around his
elo overlay (the `/obs/xzairen` source, which stays in the bottom left corner);
`?elo=off` drops that part. `?map=cover` hides the minimap behind a
"Twilight Shroud" panel, so a second source with `?map=cover&hud=off` can be
toggled with an OBS hotkey. If the frame does not line up, `?hudx=`, `?hudy=`
(px), `?hudscale=` and `?mapsize=` (default 283 px) adjust it. Positions match
his smaller HUD and minimap from December 2026; the minimap frame and its
smoke stay below the champion portraits above the minimap.

Spaceffs's rank overlay (`https://lauchgruen.de/obs/spaceffs`, marksman theme)
uses the same account and key as his A-Z overlay at `/obs/spaceffs-az`.

All streamer overlays stay visible while the streamer is offline and hide only
while the stream runs in another Twitch category than League of Legends.
Nachtdienst's overlay additionally needs a Solo/Duo or Flex game while he is live.

The two lists must use the same order when PUUIDs are supplied.

Akuma's overlay (`https://lauchgruen.de/obs/akuma`, oni theme, browser source
780 x 264) shrinks to a small bar while a game runs, reacts to wins, losses and
division changes, and enters demon mode after three wins in a row.
`?style=classic` shows the previous design. Test helpers: `?test&ingame`,
`?test&streak=3`, `?test&demo=win|loss|rankup|rankdown|demon|all`.

TLG Fabi's rank overlay (`https://lauchgruen.de/obs/tlgfabi`, browser source
780 x 264, Divine Architect Porcelain Aurelion Sol theme) behaves like Akuma's and has the same test helpers.
The effects follow his current kit: a black hole (Singularity) swaps the scenes,
wins in a row collect stardust and light up to three stars, and the third win
brings down a giant star (`demo=demon`) and sets the overlay on fire until a loss. It uses `RIOT_API_KEY_OBS_TLGFABI`. Until
December 2026 this URL showed his A-Z overlay, which is now at
`/obs/tlgfabi-az` (720 x 300).

## A-Z challenge overlays

| Streamer | OBS browser source | Theme |
| --- | --- | --- |
| TLG Fabi | `https://lauchgruen.de/obs/tlgfabi-az` | gold |
| Spaceffs | `https://lauchgruen.de/obs/spaceffs-az` | ice |
| Lauchgruen | `https://lauchgruen.de/obs/lauchgruen-az` | lauch |

Lauchgruen's rank overlay stays at `/obs/lauchgruen`; his A-Z overlay uses the
same `RIOT_API_KEY_OBS_LAUCHGRUEN` and starts `2026-11-03T18:30:00+01:00`
(Solo/Duo). Overrides use the `LAUCHGRUEN_AZ_*` prefix.

Size 720 x 300 on a 1080p canvas; add `?scale=0.8` to shrink, `?test` to keep
it visible in other categories, `?theme=gold|ice` to switch colors. While a counted game
runs it shrinks to a compact bar (`?mode=full` or `?mode=compact` pins one
layout). Test helpers: `?test&ingame` (live game on the target),
`?test&ingame=Viktor` (off-pick), `?test&demo=win|loss|letter|milestone|streak|all`.
Per champion, games count until its first win; a win completes the champion in
any order, and the target is the first champion A-Z without a win. Progress is
rebuilt from Riot match history and cached in the MongoDB collections
`az_challenge_matches` and `az_challenge_state`. Defaults per streamer live in
`AZ_CHALLENGES` (`src/lib/az-challenge.ts`).

From 2026-11-04 only the current target or the next champion counts (target
banned or taken); other picks show "zählt nicht". Each streamer's tracking
sheet (`sheetId` in `AZ_CHALLENGES`, or `<SLUG>_AZ_SHEET_ID`) must be shared as
"anyone with the link: viewer". The overlay reads it every minute:

- Match Log tab: rows whose `Counts` starts with "No" never count.
- Stats tab: a cell `Pause` with a checkbox right next to it pauses the
  challenge; games that end while it is checked do not count.

Spaceffs uses `RIOT_API_KEY_OBS_SPACEFFS` and the same `SPACEFFS_*` overrides
as below (default start `2026-10-25T19:00:00+01:00`). His Solo/Duo games count
until `2026-10-27T00:00:00+01:00`; after that only Ranked Flex counts (`queues`
in `AZ_CHALLENGES`). Setting `SPACEFFS_AZ_QUEUE_IDS` replaces that split.

```txt
RIOT_API_KEY_OBS_TLGFABI=
# Optional overrides (defaults shown)
TLGFABI_OBS_TWITCH_LOGIN=tlgfabi
TLGFABI_OBS_RIOT_GAME_NAME=TLG Fabi
TLGFABI_OBS_RIOT_TAG_LINE=7466
TLGFABI_AZ_START_AT=2026-10-15T00:00:00Z
# Comma-separated queue ids that count (420 = Solo/Duo, 440 = Flex)
TLGFABI_AZ_QUEUE_IDS=420
# Comma-separated champion names that count as done without a tracked win
TLGFABI_AZ_MANUAL_DONE=
# Comma-separated match ids played outside the challenge. Setting this
# replaces the built-in list (currently EUW1_8017912568, Viktor on 18.10).
TLGFABI_AZ_EXCLUDE_MATCHES=
```

## Docker

```bash
docker build -t lauchgruen-web .
docker run -d --name lauchgruen-web \
  -p 3000:3000 \
  -e TWITCH_CLIENT_ID=... \
  -e TWITCH_CLIENT_SECRET=... \
  -e DISCORD_CLIENT_ID=... \
  -e DISCORD_CLIENT_SECRET=... \
  -e AUTH_SECRET=... \
  -e AUTH_URL=https://lauchgruen.de \
  -e NEXTAUTH_URL=https://lauchgruen.de \
  lauchgruen-web
```

`AUTH_SECRET` must be a stable random secret and must not change between
deploys unless all users are expected to sign in again. If you also set
`NEXTAUTH_SECRET` for compatibility, use the exact same value.

Do not set `AUTH_REDIRECT_PROXY_URL` for this deployment. It is only intended
for OAuth callbacks routed through a separate proxy deployment, not for the
normal tournament domain.

## Operational safety

Create a MongoDB backup before tournament migrations, archive/reset actions,
or large roster changes. Run `mongodump` from a host that can reach MongoDB and
write the archive outside the application container:

```bash
mongodump --uri="$MONGODB_URI" --archive="lauchgruen-$(date +%F-%H%M).archive" --gzip
```

Restore into a temporary database first and verify the archive before using it
against production. Keep at least one recent off-host copy.

Rotate `AUTH_SECRET`, Discord/Twitch client secrets, bot tokens, Riot API keys,
MongoDB credentials, and internal admin/event tokens whenever they have been
posted in chat, logs, screenshots, or issue trackers. Restart every app process
after rotation. Changing `AUTH_SECRET` invalidates existing login sessions.

After deployment, verify `/tournament/admin/status`. It intentionally exposes
only health and counter information to tournament owners, never credentials.

## Cloudflare and HTTPS

The application sends CSP, HSTS, Referrer-Policy, clickjacking protection, and
MIME-sniffing protection in production. Cloudflare must still redirect the
first unencrypted request before it reaches the application:

1. Set **SSL/TLS encryption mode** to **Full (strict)**.
2. Enable **SSL/TLS > Edge Certificates > Always Use HTTPS**.
3. Keep every `*.lauchgruen.de` service available over HTTPS because the app
   sends HSTS with `includeSubDomains`.
4. Do not enable HSTS preloading until every present and future subdomain has
   been audited. Preloading is intentionally not requested by the app.

After deploying, verify both schemes. The HTTP request must return a redirect,
and the HTTPS response must contain the security headers:

```bash
curl -I http://lauchgruen.de/
curl -I https://lauchgruen.de/
curl -I http://tournament.lauchgruen.de/
curl -I https://tournament.lauchgruen.de/
```

## Caddy

Point the always-on domains at this app:

```txt
lauchgruen.de, www.lauchgruen.de, tournament.lauchgruen.de {
    reverse_proxy localhost:3000
}
```

Point the live quiz domains at the separate `Quizz` deployment when it is
online:

```txt
quiz.lauchgruen.de {
    reverse_proxy <quiz-host>:3000
}
```
