# Plex Center (Ltek): integration + card

One HACS **integration** (`plex_center`) that also serves the **Dashboard card** (`custom:plex-center-card`).
The integration holds every Plex connection and runs playback; the card is only a front end. Supersedes the
card-only plan in `/shared/user/code/plex-library-card/PLAN.md` (that code is the starting point for the card).

Repo: `Ltek/plex-center` (HACS category *integration*), working copy `/shared/user/code/plex-center`.
Version `YYYY.MM.DD.BUILD` in `manifest.json` and the card's `BUILD_NUMBER`, CHANGELOG `## v<version>`, tag on push.

## Verified 2026-11-14

- HA's Plex integration exposes its loaded servers: `homeassistant.components.plex.helpers.get_plex_servers(hass)`
  (`{machine_id: PlexServer wrapper}`; `.plex_server` is a plexapi `PlexServer` logged in with the admin token).
- `wrapper.switch_user(username)` / plexapi `PlexServer.switchUser(username)`: the admin opens the server as a
  managed Home user, **no PIN**. HA uses it for `play_media`'s `username`.
- Internal API → fallback: the Plex config entry's `server_config` (`url`, `token`, `verify_ssl`) + our own
  `plexapi.server.PlexServer(...)`. plexapi is already installed with HA (Plex requires `PlexAPI==4.18.2`).

## Integration

**Setup (config flow, no login):** pick the Plex server (from the Plex integration). Options: the TVs, each =
name + Plex Home user (dropdown of the server's users; suggested by name: Living Room TV ↔ LivingRoom) + players
(PiPup, ADB, Plex client, suggested by area/name) + route (auto / PiPup / ADB / Plex). Tokens never leave HA.

**Per-user servers:** one `PlexServer` per mapped user (switchUser, cached, refreshed on 401). Admin TVs (PIN)
use the admin server directly; no PIN is ever asked for or stored.

**Websocket commands (card API, `plex_center/…`):**

| Command | Returns |
|---|---|
| `config` | TVs (name, user, players, route, live state), libraries per TV user, version |
| `items` | a library's items for a TV's user: paging, sort (title, added, year, rating, last viewed), filters (unwatched, in progress, genre, year, content rating), search |
| `hubs` | Plex hubs for the user: On Deck / Continue Watching, Recently Added, … (server or library) |
| `item` | full details: summary, year, rating, runtime, genres, cast, resume offset, watched, trailer/extras, seasons → episodes |
| `sessions` (subscribe) | who's watching what on which player: user, device, title, poster, progress (pushed on change) |
| `image` | signed image URL (`/api/plex_center/image/<server>/<key>?…`, served by an authenticated view; no token in the URL) |
| `random` | a random pick from a library / filter (Surprise me) |

**Actions (services):** `plex_center.play` (tv, item key or search, mode play / resume / restart / next episode),
`plex_center.play_trailer` (tv or "here"), `plex_center.control` (play, pause, stop, seek, skip, home). They run the
routes proven in `/shared/user/tv-tests/`:

- **PiPup**: `pipup.launch_app` uri + `click` (`action-button-watch` / `action-button-watchFromStart`) + `method: ok`;
  Back before starting if something plays; Stop = Back; seek via media_player / `pipup.seek`.
- **ADB**: `androidtv.adb_command` wake + `am start` link, then OK (play) or tap Restart by id; Back / Home keys.
- **Plex** (Plex Web, Plex HTPC: clients that accept remote control): `media_player.play_media` with the Plex
  payload (`username`, `offset`, `resume`).

**Entities:** per TV a `media_player.<tv>_plex_center` (combined now playing: Plex session + PiPup/ADB state,
poster, series/season/episode; play/pause/stop/seek routed as above) and a `sensor.plex_center_watching` (count +
sessions). The integration registers the card's JS (static path + `add_extra_js_url`), like Tautulli Active Streams.

## Card (front end only)

From plex-library-card, with: name **Plex Center**; TV picker chips / dropdown / hidden (fixed TV per card); all data
from `plex_center/*` (no browse_media, no sign_path); Home rows: Continue Watching (per TV user, with progress),
Recently Added, upcoming-media sensor rows (Radarr/Sonarr), **Watching now**; library grid with real filters/sort;
detail with summary, cast, Resume <time> / Start over / trailer; now-playing views: **slim bar** (top/bottom,
controls toggle) and **side panel** (tablet); Up next, Surprise me, profile lock; layouts auto / tablet / phone.
Integrations panel lists what was detected (Plex, PiPup, ADB, Android TV Remote, Cast, Tautulli, Sonarr, Radarr,
upcoming-media sensors).

## Steps (each tested before the next): all done by v2026.11.14.15

1. Integration skeleton: manifest, config flow (server pick), options (TVs ↔ users ↔ players), per-user servers.
   Tests with pytest + HA test harness or plain mocks.
2. Websocket API: `config`, `items`, `hubs`, `item`, `image` view. Tests.
3. Card moved to the new API; rename; picker option; integrations panel; now-playing views.
4. Playback in the integration (`play`, `control`, routes) + `sessions` subscribe + entities.
5. Trailers, Up next, Surprise me, profile lock, Watching now.

Not planned: management of the library, Plex sign-in, notifications (automations' job).

## Roadmap / to-do (updated 2026-11-14, v2026.11.14.15)

### Done
- Integration: no-login per-TV Plex users, TV detection + Configure page with explanations, websocket API, image proxy,
  playback routes (PiPup `method: ok`, ADB, Plex remote control), actions `play`, `control` (incl. volume / power),
  `play_trailer`, `mark`; search, filter choices, Plex hubs.
- Card: Home with Watching now, Continue watching, Recently Added / Coming Soon / Plex row sections (any number; sensor
  choice; Movies / TV filter + toggle chips; Row / Column; items to show, scroll, Auto Rotate ticker / fade with fade
  time; header, divider, item size & shape, text & colors, info lines), Home search across libraries, library tabs
  with order, filters (unwatched, genre, decade, rating, under 2 h) and sort, details (target TV or this device,
  Resume / Start over, next episode, trailer with YouTube search fallback, mark watched, auto-close), now playing
  (side panel fitting the screen, slim controls top / bottom with remote buttons, scrub, volume, power), configurable
  header (two headers, three rows, left / middle / right, TV icons, search width), Appearance, tablet / phone layouts.
- Old upcoming-media sensor rows migrate into sections.

### To check on the user's system (built, not yet confirmed)
- [ ] Plex's own trailer (an extra) opens and plays from its `plex://libraries/…/unmatched/…` link + Watch press.
- [ ] *Under 2 h* filter (Plex `duration<<`).
- [ ] Power off through PiPup: the TV may go into a standby PiPup can't wake from (seen 2026-11-13); remote needed.
- [ ] Mark watched / unwatched refreshes everywhere for the TV's user.
- [ ] Plex rows (hubs) list and items for managed users.
- [ ] SHIELD (media room): PiPup + `method: ok` (only TCLs tested).

### Next (card editor)
- [x] **Global defaults: gather every card-wide setting** (done in v2026.11.26.150) (user's request, 2026-11-25). Move into Global defaults:
  - *Counts as watched at* (`watched_pct`), now in Continue watching: it also decides Next Episode and the watched ticks.
  - From the Library panel's *Every screen* part, the settings that apply on every page: *Start on* (`start_tab`),
    *Hold to play* and its hold times (`hold_play`, `hold_ms`, `hold_mark_ms`, `hold_markall_ms`), *Tapping a poster*
    (`tap_action`), *Remember the tab, filters, sort and view* (`remember_view`), *Recent searches*
    (`recent_searches`), and the details popup's *Target dropdown*, *"This device" opens* and *Auto-close time*
    (`popup_target`, `local_app`, `popup_timeout`). The A–Z jump bar stays in Library.
  - *Weeks start on* (`week_start`) next to Date format and Clock (Calendar keeps a link).
  - Check: the *"New" flag on unwatched items* (Appearance → Posters) applies to every row; leave it in Appearance
    unless it reads better with the watched settings.
  - Keep a short "set in Global defaults" link where each setting used to be, so nobody hunts for it. Config keys
    don't change (editor only), so nothing in anyone's YAML moves.

- [x] **Old-style chips in the editor → the normal `plce-pick` chips** (done in v2026.11.26.151) (user's request, 2026-11-26; next build). The
  buttons that use the older `plce-chip` look (light outline, larger, as in the Log panel) become the editor's usual
  chips:
  - Log: **Errors / Errors and info** (a choice: `plce-pick`, lit when chosen), **Refresh** and **Clear** (actions).
  - Showtime Remote: **Add a button** and the lighting examples (`data-rmladd`), **Remove** (`data-rmldel`).
  - The Reset chips (`data-secreset`, `data-scrreset`, `data-hreset`, `data-fldreset`, `data-lookresetall`,
    `data-rowtextclear`): same chip size and shape, keeping their red hover so they still read as a reset.
  - Leave the non-button labels as they are (Controls layout's Row / place / style tags, "In use", "Hidden").
  - Check every panel in a render afterwards for any other button that still has the old look.

- [x] **Easy AV Control**: Activity button, room found from the activities' devices, live flow in the Now playing
  area (v2026.11.27.154).
- [x] **Play when ready** (Easy AV Control; v2026.11.27.155): Play on a title while the TV's room is off starts the room's activity, waits
  until it's on, then plays.

### Roadmap from 2026-11-29 (TV tests and the Showtime Remote)

Next build:
- ~~Audio track key~~: dropped. The Plex app ignores `MEDIA_AUDIO_TRACK` (and `CAPTIONS`) through every route (SHIELD, 11-29). Subtitles is hidden by default (.184).
- **Auto wake / sleep through the Android TV Remote first** (`media_player.turn_on` / `turn_off`): fastest both ways
  on the SHIELD (by the first check, ~2.4 s); then PiPup's sleep key (3.0 s) / ADB (calls 3.9–5.8 s). PiPup's wakeup is
  slow (7.7 s). Never PiPup's `turn_off`.
- **Screensaver off: the Android TV Remote's BACK or HOME** (0.4 s); its OK doesn't end it.
- **Failed actions in Plex Center's log, all of them:** the card writes a failure Home Assistant rejected before Plex
  Center saw it (the Subtitles error after an update without a restart) into Plex Center's log.
- **Restart warning:** the card says "Restart Home Assistant" when the integration's version is older than the card's.

- **Seek per TV:** the SHIELD's seek is exact with the Android TV Remote's presses (4 runs within 4 s): set
  Theater → Commands → Seek → Android TV Remote (the user's setting). The TCL's isn't (20–175 s off).
- **Long seeks with a D-pad hold, then presses:** holds move steadily (about 50 s + 55 s per second held, measured
  up to 4 s). After the 8 s / 15 s holds are measured (Seek card), seek = one hold to get close, read the position,
  then 10 s presses to finish. Much faster than 180 presses for 30 minutes.

To decide / check with the user:
- ~~`start_room: false` also skips a TV's own Room power / Room status entity~~ (done in .183, for tests).
- Resume at 5:00 went back to the menu and stopped: needs Plex Center's log from that run (11-28 18:09–18:11).
- No exact seek found: key seeks land 20–175 s off, the Plex player's seek does nothing, D-pad hold is coarse
  (2 s = −175 s). D-pad scrubbing works best so far (user, 11-29): the seek test card (`card-tv-seek.yaml`) has the
  D-pad calibration rows (taps and 1 / 2 / 4 s holds, both ways); then build a seek from a hold plus taps, and Resume at.
- Not yet tried on the TVs: the Subtitles and Info keys in the Plex app; Sleep's triggers when a real timer ends;
  the Living Room (TCL) wake / sleep / screensaver tests; the remaining Not tested cells in the PiPup summary.
- Send `test-tv/reference/pipup-author-summary.md` to the PiPup author (seek and playback state without a media
  session, faster keys, an error when a command does nothing).

### Next (recommended, in order)

0. [x] **Fresh after waking** (the Companion App): newer card code / dashboard config → reload once; Plex Center settings → redraw in place; pushed when saved on another screen. Done in .202.

1. [ ] **Entity per TV** `media_player.<tv>_plex_center` (now playing with poster / show / episode; controls routed) and
   **`sensor.plex_center_watching`**. Lets the Theater Movie Lighting automation use one entity per room.
2. [ ] **"New title added" event** (`plex_center_new_title`) for notifications; replaces the Plex Recently Added sensor
   for automations.
3. [ ] **Health checks** in HA Repairs: PiPup too old, clicks not allowed for Plex, ADB disconnected.
4. [ ] **Kids limit per TV** (max content rating, enforced in the integration).
5. [ ] **Collections and playlists** as tabs or chips.
6. [ ] **Voice** (Assist custom sentences → `plex_center.play`).

### Planned: backup and sharing (import / export) — 2026-11-28

Main purpose: backup and recovery. Second: sharing a setup with other users. Additional Buttons already has its own
Export / Import (.177); the format below grows from it.

**What a file can hold (parts, each optional):**

| Part | Lives in | Notes |
|---|---|---|
| Layout | card config: screens, Home sections, rows, styles, header / tab order | per screen type |
| Controls | card config: controls layout, Showtime Remote (buttons, Additional Buttons per TV, holds) | per TV parts keyed by TV id |
| Card settings | card config: look, accent, clock, holds, Demos picker, everything else | |
| TV settings | integration (config entry options): TVs, players, command mappings, skip lengths, Easy AV / room hooks | via a new websocket `plex_center/backup` |
| Demos | integration store: sequences settings, labels, clip order / skips | per TV |

Never in a file: the Plex token, server URLs with tokens, passwords, learned data (keys-first, lag), logs.

**Format:** one JSON file, `{type: "plex-center/backup", version: 1, card: <build>, created: <UTC>, mode: "backup" | "share", parts: {...}}`.
Each part carries its own `version` so old files can be migrated with the card's `normalizeConfig` (and the
integration's options migration) instead of being rejected.

**Two modes:**
- **Backup** (default): everything chosen, exactly, with entity ids and TV ids. Restores this house.
- **Share:** leaves out what's personal: entity ids become placeholders (`light.*` with the friendly name as a hint),
  TV ids become "TV 1", "TV 2" with their names, and room / AV entities are dropped. On import the user maps each
  placeholder to an entity of theirs (a picker per item, pre-filled by name match) and each TV to one of theirs.

**Where:** a "Backup and share" panel at the top of the editor: Export (pick parts and mode → Copy / Download) and
Import (paste or open a file → preview → apply).

**Import flow:**
1. Read and check the file (type, version, sizes); unknown keys dropped, like `rmaClean`.
2. Preview: per part, what changes (added / replaced / removed counts), and entities this Home Assistant doesn't have.
3. Per part: Replace or Merge (Merge = lists appended, settings only where not set).
4. Share files: the entity and TV mapping step.
5. Apply: card parts through the editor (one config change, so the Dashboard editor's Cancel undoes it); integration
   parts through the websocket, after a confirm, since they apply at once to every dashboard.
6. Keep the previous card config and integration options in localStorage / the integration's store as "Undo the
   last import" for 7 days.

**Phases:**
1. Card-only backup (layout, controls, settings): export / import, Replace only, with Undo.
2. Integration parts (TV settings, Demos) through `plex_center/backup` (admin only), with a confirm.
3. Share mode with the mapping step; Merge.
4. Optional: a scheduled backup file from the integration (to `/config/plex_center/backups/`, last 10), for recovery
   after a broken dashboard.

**Open questions for the user:** keep integration parts in the same file or a separate one; whether Share files
should include Demos labels; how many automatic backups to keep.

### Planned (2026-12-04, ideas from Eugen417/ha_plex_smart)
- [ ] **Move to through Resume, not a seek.** Read the position from the server's session, stop the title on the old
  TV, set the saved position 5 s earlier on the server (like Start over's `from_start`, which sets 0), then Play with
  Resume on the new TV: Plex opens it there itself, no key presses. Option: turn the old room off. A seek only as a
  fallback for a TV with no Resume button.
- [ ] **Protect the saved position.** Keep each title's last confirmed position; a few seconds of accidental play from
  0:00 (a start that didn't seek, then stopped) must not replace it.

### Maybe
- [ ] **Voice through Assist**: LLM tools (play a title on a TV, resume, control, move) over `plex_center.play` /
  `control`, plus a parser for plain commands ("pause", "seek to 30 minutes") that needs no AI. (Next #6 is the
  smaller custom-sentences version.)
- [ ] **More like this** on the details page, from Plex's `/library/metadata/{id}/similar`.

### Findings: Harmony on the Theater (test 2026-12-04)
- Fast forward / Rewind presses are exact (+30 s / −10 s), the same as over the Android TV Remote or ADB.
- Held keys jump far by amounts that don't repeat (Rewind held 1 s: −426 s and −505 s; D-pad Right held 8 s: +577 s)
  and often leave Plex paused in scrub mode. At most a rough first jump for the checked seek to correct.
- Pause is a toggle (a second Pause plays it again): never send Pause / Play without checking the state.
- Back leaves the player. D-pad scrub + Select takes 3.5–11.5 s a call.
- So: no Harmony seek route. Harmony only for the activity and power.

### Findings: checked seek on the SHIELD (2026-12-08)
- Checked seek works on the SHIELD: landed +6 s and +7 s off.
- Too slow: 32–45 s for a 15 min seek.
- [ ] Try Presses per group 5–6 on the SHIELD.
- [ ] For jumps over 5 min: Resume at the position instead of presses (set the saved position on the server, then
  Play with Resume, as planned for Move to).

### Later
- [ ] **Calendar** (upcoming movies and episodes, a day at a time), source: Prismarr. User's idea, 2026-11-14.
- [ ] Optional Tautulli Active Streams rows (popular this week, recently watched by user), only if installed.
- [ ] PiPup feature request (posted): foreground app + screenshot endpoint, so ADB is no longer needed for the
  screenshot background.

### Not planned
- Library management, Plex sign-in in the browser, notifications from the card (automations' job), Google Cast
  playback (plays in Cast's own receiver, not the Plex app).
