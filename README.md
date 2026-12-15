<h1 align="center">Plex Center (Ltek)</h1>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="custom_components/plex_center/brand/dark_logo.png">
    <img src="custom_components/plex_center/brand/logo.png" alt="Plex Center" width="200">
  </picture>
</p>

<p align="center">
  <strong>Full featured Plex control and dashboard, for every room in the house</strong><br>
  A Home Assistant integration with its own dashboard card: browse your Plex library as posters and play on your TVs.
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Ltek&repository=plex-center&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Open your Home Assistant instance and open this repository in HACS."></a>
</p>

---

### ✨ Highlights

- 🎨 **Customize any display** (phone and tablet, portrait and landscape) with a visual editor
- 📺 **Control your Android / Google TVs** the way you would with the physical remote
- 🔒 **No Plex login in the browser** and no tokens on the dashboard
- ✅ **Works with the 2026 Plex app for Android TV**, which no longer accepts remote control from Home Assistant
- ⚡ **Start, Resume and show on any TV**, even when the AV system is off: Plex Center powers the room on first
- 👪 **Every room its own Plex Home user**, with its own Continue Watching and watched marks
- 📅 **Calendar and Coming Soon** straight from Sonarr and Radarr, with nothing to type
- 🎛️ **Showtime Remote**: a full-screen remote for a dark room, with lighting, sleep timer and Demos
- 🍿 **Demos** to show off a theater: trimmed clips, played one by one or straight through
- 🤖 **Automations**: events and scenes at the intro and the credits, and actions for everything
- 📋 **Its own log** of what it did, in the card

---

## 📚 Table of Contents

- [Screenshots](#-screenshots)
- [Quick install (5 minutes)](#-quick-install-5-minutes)
- [What you get](#-what-you-get)
- [It handles the hard parts](#-it-handles-the-hard-parts)
- [What you need](#-what-you-need) — and PiPup / Plex Home user setup
- [Actions](#-actions) — for your automations and scripts
- [Intros and credits](#-intros-and-credits)
- [Demos](#-demos-show-off-the-theater)
- [Easy AV Control](#-easy-av-control-power-the-room-on-and-off)
- [Rooms with several devices](#-rooms-with-several-devices-a-theater)
- [Notes](#-notes)
- [Credits](#credits)

---

## 📸 Screenshots

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/tablet1.JPG"><img src="screenshots/tablet1.JPG" width="100%" alt="Home on a large screen: Next episode, Continue watching, Recently Added and Coming Soon"></a><br><sub>Home on a large screen: Next episode, Continue watching, Recently Added and Coming Soon</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/tablet2.JPG"><img src="screenshots/tablet2.JPG" width="100%" alt="A movie's details next to Home: ratings, Play on, Trailer, Mark watched, Resume"></a><br><sub>A movie's details next to Home: ratings, Play on, Trailer, Mark watched, Resume</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/phone1.jpg"><img src="screenshots/phone1.jpg" width="100%" alt="Phone: Watching now and the Home rows, every control in the bottom bar"></a><br><sub>Phone: Watching now and the Home rows, every control in the bottom bar</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/Phone2.jpg"><img src="screenshots/Phone2.jpg" width="100%" alt="Phone: the one-button page menu"></a><br><sub>Phone: the one-button page menu</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/Calendar.JPG"><img src="screenshots/Calendar.JPG" width="100%" alt="Calendar from Sonarr and Radarr: episodes, cinemas, digital and Blu-ray"></a><br><sub>Calendar from Sonarr and Radarr: episodes, cinemas, digital and Blu-ray</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/ComingSoon.JPG"><img src="screenshots/ComingSoon.JPG" width="100%" alt="Coming Soon: movies and TV, side by side"></a><br><sub>Coming Soon: movies and TV, side by side</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/NowPlaying-movie.JPG"><img src="screenshots/NowPlaying-movie.JPG" width="100%" alt="Now playing: progress, ends-at, skip, volume, power and Move to"></a><br><sub>Now playing: progress, ends-at, skip, volume, power and Move to</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/Launcher.JPG"><img src="screenshots/Launcher.JPG" width="100%" alt="Now playing another app: the TV's own screen"></a><br><sub>Now playing another app: the TV's own screen</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/NowShowingremote.JPG"><img src="screenshots/NowShowingremote.JPG" width="100%" alt="Showtime Remote: full screen, for a dark room, with lighting and sleep"></a><br><sub>Showtime Remote: full screen, for a dark room, with lighting and sleep</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/demos.JPG"><img src="screenshots/demos.JPG" width="100%" alt="Demos: play clips one by one, straight through or on a loop"></a><br><sub>Demos: play clips one by one, straight through or on a loop</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/demo-builder.JPG"><img src="screenshots/demo-builder.JPG" width="100%" alt="Demo builder: make collections of clips and put them in order"></a><br><sub>Demo builder: make collections of clips and put them in order</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/Surprise.JPG"><img src="screenshots/Surprise.JPG" width="100%" alt="Surprise me: a random pick, played after a short countdown"></a><br><sub>Surprise me: a random pick, played after a short countdown</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/PowerOnPlay.JPG"><img src="screenshots/PowerOnPlay.JPG" width="100%" alt="Play while the room is off: power on first, then play"></a><br><sub>Play while the room is off: power on first, then play</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="screenshots/selector.JPG"><img src="screenshots/selector.JPG" width="100%" alt="The TV picker, with each TV's state"></a><br><sub>The TV picker, with each TV's state</sub>
    </td>
  </tr>
</table>

---

## 🚀 Quick install (5 minutes)

1. Install **Plex Center** from HACS (category *Integration*) and restart Home Assistant.
2. **Settings → Devices & services → Add integration → Plex Center**, and pick your Plex server.
3. Add the card to a dashboard:

```yaml
type: custom:plex-center-card
```

Most of it is hands-off:

- **Your Plex server** comes from the Plex integration you already have.
- **Your TVs** are found from your PiPup and Android TV (ADB) players. Each TV's other players (its Plex player,
  Android TV Remote and Google Cast) are matched by area, else by name.
- **Each TV's Plex Home user** is matched by name ("Living Room TV" → LivingRoom), so every room gets its own
  Continue Watching and watched marks.
- **Coming Soon and the Calendar** read Sonarr and Radarr directly through Home Assistant's own Sonarr / Radarr
  integrations. Plex Center reuses their address and API key, so there's nothing to type and no extra sensors or
  integrations to install. Existing upcoming-media sensors also work as a Coming Soon source.
- **Easy AV Control rooms** are found by the activity that uses the TV, else the TV's area (when
  [Easy AV Control](https://github.com/Ltek/easy-av-control) is installed; recommended for complex systems and home
  theaters).
- **Find new TVs** (Plex Center → Configure) adds ones you set up later, and shows each TV's Plex Home user and
  players. Everything else is in the card's visual editor.

A new card fits the screen it's on with no settings: phones get every control in a bottom bar, large screens get one
header row.

---

## 🎥 What you get

- **Home:** Watching now on every TV, Continue watching, Next episode, Recently Added, Coming Soon and Plex's own
  rows. Each row has its own look (posters, fanart, banners), per screen type.
- **Library pages** with search, filters (unwatched, genre, decade, rating, under 2 h), sorting, a jump bar and
  **Surprise me**.
- **Details** for movies, shows and episodes: ratings, 4K / Atmos badges, cast, seasons and episodes, Trailer, Mark
  watched, and **Play on** any TV.
- **Now playing:** artwork, progress, ends-at time, skip and seek, volume, power, Move to another TV, and Skip intro /
  Skip credits from Plex's markers. Other apps show their poster or the TV's own screen.
- **Showtime Remote:** a full-screen remote made for a dark room, with lighting buttons, sleep timer and Demos.
- **Calendar** from Sonarr and Radarr: episodes, and movies in cinemas, digital and on Blu-ray.
- **Tablet and phone layouts**, each set up separately: header or bottom bar, a one-button page menu, and controls
  where your thumb is.

---

## 🔧 It handles the hard parts

- **Turns the room on first.** Play while the theater is off asks "Power on and play?", starts your Easy AV Control
  activity (or your own Room power entity), waits for the picture, then plays. Trailers too.
- **Resume after the TV was turned off.** Plex keeps a paused session after a TV goes off. Plex Center reads the TV's
  real power state, remembers what was playing and offers Resume.
- **Seeks that land.** Where the Plex app takes no seek command, Plex Center presses Fast forward / Rewind in rounds,
  reading the position from the Plex server after each, until it's within one press.
- **Per-TV routing.** Each command goes through what works on that TV: PiPup, ADB, the Android TV Remote or Plex's
  own remote control, with a fallback when one doesn't respond.
- **Automations:** events and scenes at the credits and the intro, a credits-started event, and actions for play,
  control, resume, room power and demos.
- **Demos:** play trimmed clips one by one or straight through to show off a theater, each paused just before its end
  so Plex's "up next" never shows.
- **Its own log** of what it did (each Play with its steps and times, room power, timers, errors), in the card.
- **Open screens stay current.** A phone left in the background picks up new versions and settings when it wakes up.

---

## 🧩 What you need

| Part | Used for |
|---|---|
| **[Plex](https://www.home-assistant.io/integrations/plex/)** integration | the Plex server (Plex Center uses its connection) |
| **[PiPup](https://github.com/mhoogenbosch/PiPup)** app 0.32+ on the TV, with **[ha-pipup](https://github.com/mhoogenbosch/ha-pipup)** 1.32+ | playing on Android / Google TVs, pause, seek, Stop, Home (recommended) |
| or the **[Android TV (ADB)](https://www.home-assistant.io/integrations/androidtv/)** integration | the same without PiPup |
| optional: **[Android TV Remote](https://www.home-assistant.io/integrations/androidtv_remote/)** integration | the TV's power state, and turning it on and off (found automatically) |
| optional: **[Google Cast](https://www.home-assistant.io/integrations/cast/)** integration | what other apps play, when PiPup and ADB don't say (found automatically) |
| optional: **[Sonarr](https://www.home-assistant.io/integrations/sonarr/)** / **[Radarr](https://www.home-assistant.io/integrations/radarr/)** integrations | Coming Soon and the **Calendar** (upcoming episodes; movies in cinemas, digital, Blu-ray). Plex Center reuses their address and API key; the key stays in Home Assistant |
| optional: **[Easy AV Control (Ltek)](https://github.com/Ltek/easy-av-control)** | powering the room on before playing, and its activities in the card. Recommended for complex AV systems |
| optional: Plex Web / Plex HTPC | played on directly through Plex's own remote control |

**PiPup setup:** on each TV, turn on media session access and allow clicks in Plex (ha-pipup's gear icon →
*Advanced install*, or `install.sh --media --click com.plexapp.android <tv-ip>`).

**Plex Home users:** give each TV's Plex app its own managed user **without a PIN** (LivingRoom, PlayRoom, …).
Plex Center opens the server as that user, so each room has its own Continue Watching and watched marks. A TV
signed in as the owner uses the owner's view.

---

## 🧰 Actions

```yaml
action: plex_center.play
data:
  tv: Living Room TV
  title: Bill & Ted's Excellent Adventure   # or key: "720622"
  mode: play                                # play (resume) | restart | next (next episode of a show)
```

```yaml
action: plex_center.control
data:
  tv: Living Room TV
  action: pause        # play | pause | play_pause | stop | home | seek | skip | volume_up | volume_down | mute | power_on | power_off
  value: -10           # seconds, for seek / skip
```

```yaml
action: plex_center.play_trailer
data:
  tv: Living Room TV
  key: "720622"        # a Plex title's own trailer, played in Plex; or url: a YouTube link, played in the TV's YouTube app
```

```yaml
action: plex_center.resume
data:
  tv: Living Room TV   # turn the TV on and carry on with what was playing when it was turned off
```

```yaml
action: plex_center.mark
data:
  tv: Living Room TV
  key: "720622"
  watched: true        # for the TV's Plex user
```

```yaml
action: plex_center.search          # returns the results: use response_variable
data:
  query: Ratatouille
  tv: Theater                       # optional: search as this TV's Plex user (their libraries, watched state)
  type: any                         # any | movie | show | episode
  limit: 10
response_variable: found            # found.results: [{key, type, title, year, watched, show, season, episode, library, ...}]
```

```yaml
action: plex_center.sleep_timer
data:
  tv: Theater
  minutes: 60          # 0 = no time limit
  after: true          # or: turn off when what's playing ends
```

```yaml
action: plex_center.room_power
data:
  tv: Theater
  "on": true           # the TV's own Room power entity (an Easy AV Control room uses that integration's actions)
```

```yaml
action: plex_center.position       # returns where playback is: use response_variable
data:
  tv: Theater
response_variable: pos             # pos.position (seconds), pos.state, pos.source (server or player)
```

`plex_center.control` with `action: seek` also returns the seek's result (`target`, `landed`, `rounds`, `took_s`) when
called with `response_variable`.

## 🎬 Intros and credits

Plex Center reads Plex's intro and credits markers for what plays on each TV (once per title). Now playing shows
**Skip intro** during an intro, and **Skip credits** during credits that come before the end. Up next shows from the
start of the final credits.

When the final credits start, Home Assistant gets a `plex_center_credits_started` event (`tv`, `tv_name`, `key`,
`title`, `show`, `user`, `credits_start`, `credits_end`), and the TV's **At the credits** scene or script runs, if set
(TV settings in the card editor). It fires when playback reaches the credits, not when a title is resumed inside them.

```yaml
triggers:
  - trigger: event
    event_type: plex_center_credits_started
    event_data:
      tv: theater
actions:
  - action: scene.turn_on
    target:
      entity_id: scene.theater_lights_up
```

## 🍿 Demos (show off the theater)

A library of short, already-trimmed clips (by default the Plex library **Demos**, type Other Videos) that plays clip
by clip or straight through. Each clip is paused (or stopped) just before its end, so Plex's "up next" screen never
shows, then the next one starts after a short gap. The volume is never changed.

- **Set up** (admins): card editor → **Demo builder** (its own group, before Apps & devices). Pick a TV, tick
  **Demos on this TV** and choose its library; that library is then left out of Home, the library tabs and Surprise
  me. The same section has every demo setting: Pause or Stop at a clip's end and how long before it, the gap between
  clips, when the session ends after the last clip (its last frame stays on screen; nothing is pressed), a **session entity** set at the start and set back at
  the end (also when stopped, on an error, or after a Home Assistant restart: handy for a lighting-automation
  bypass), and PiPup popups (each clip's label and number; a start and an end message).
- **Demo builder** (admins): a full page, opened from that section or from the Demos pane. Tick clips (with a search
  box), make a collection of them or add them to one, put a collection's clips in order, take clips out, rename or
  delete a collection, give it a description, and give clips (scene) labels, in the library list or inside a
  collection. A collection is a Plex collection in the demo library; its description is the collection's Plex summary.
- **In the Showtime Remote** (same section): the collections as a dropdown (default) or buttons, and whether admins
  see the Demo builder button there.
- **Play**: open the Showtime Remote and tap **Demos** (tap it again, or ×, to close the pane). The collections show
  their number of clips and running time. Pick one, then One clip / Play through / Loop. Before or during the demo,
  **leave clips out** (⊖, put back with ⊕) and **change the order** (up / down): for this demo only, the collection
  keeps its own. Each clip shows Played, Playing, Up next or Left out; the demo shows its time left and when it ends,
  with Previous / Pause / Next / Stop.

```yaml
action: plex_center.demo_play
data:
  tv: Theater
  sequence: Atmos showcase   # all (the whole library) or a collection
  start: 1                   # the clip to start with
  mode: all                  # one | all | loop
  skip: ["720622"]           # optional: clips left out (Plex keys)
  order: ["720625", "720622"]   # optional: this demo's order (the rest follow)
```

```yaml
action: plex_center.demo_control
data:
  tv: Theater
  action: next               # next | previous | pause | resume | stop, a clip number,
                             # skip:<key> / unskip:<key>, or move:<key>:<after key or first>
```

**Entities**, one of each per TV with Demos on (named after the TV; for a TV named Theater):

- `sensor.theater_demo_collections`: the number of collections. Attributes: `library`, `all` and `collections`
  (each with `id`, `title`, `clips`, `seconds`, `length`, `description`), `titles`, `selected`, and what the demo is
  doing (`demo_state`, `demo_collection`, `demo_clip`, `demo_clips`, `demo_label`).
- `select.theater_demo_collection`: "All of <library>" and each collection. Choosing one only sets it; nothing plays.
  Pass its state to `plex_center.demo_play` as `sequence` (a collection's title, or "All of …", works there).

They follow changes made in the Demo builder at once, and changes made in Plex itself within 5 minutes.

`plex_center.demo_sequences` (with `response_variable`) returns the TV's demo library and its collections:
`sequences` (id, title, number of clips, description) and `titles`, for example to fill an `input_select`.

`plex_center.demo_status` (with `response_variable`) returns what the demo on a TV is doing: `state`, `index`,
`total`, `label`, `ends_at`, and `timing` (where the last clip was paused against where it aimed).

## 🔌 Easy AV Control (power the room on and off)

The Showtime Remote can have a **System power** button (card editor → Showtime Remote → Buttons → System power: at
the top or in the bottom row; off by default). Hold it 3 s to turn the TV's room on and 5 s to turn it off, the
same times as the Activity button. It uses the TV's Easy AV Control room, or the TV's own Room power entity (then
`plex_center.room_power` with `on: true / false` does the same from an automation).

With [Easy AV Control (Ltek)](https://github.com/Ltek/easy-av-control) installed, Plex Center finds each TV's room by
itself: the room with an activity that uses one of the TV's players (PiPup, ADB, Android TV Remote, Cast or Plex), else
a room in the TV's area. TV settings → *Easy AV Control → Room* shows what it found, and can pick another room or none.

- **Activity button** (Controls layout; next to the TV picker by default): **hold 3 s** to power on. With one activity
  that uses the TV it starts; with several, their menu opens and a tap starts one. While the room is on, **hold 5 s** to
  power it off, or tap to see it. Both times are in Global defaults (0 = a tap, then confirm). Only the activities that
  use the TV are offered.
- **The room's flow in the Now playing area** while it starts, turns off or fails: the step, what it's doing (warming
  up the projector, 42 s), every device's state, warnings, and on failure the error with Retry and Turn off. The
  library stays usable next to it; once the room is on (or something plays) Now playing takes over. On phones a slim
  bar shows it; tap it for the full flow. Started from a wall switch or an automation, it shows the same.
- **Play when ready**: Play on a title while the room is off turns it on first (asking which activity when several use
  the TV), shows *Then playing …* with **Cancel** in the flow, and plays once the room is on. If the room fails, the
  flow shows the error and **Retry and play**. Works for `plex_center.play` from automations too (`activity:` picks
  one, `start_room: false` skips it). Switch it off per TV in TV settings; a TV with its own Room power / status
  entities keeps using those.

## 🏠 Rooms with several devices (a theater)

A TV can have a **Room power** entity and a **Room status** entity (in the TV's settings). Plex Center doesn't
know your devices: your own automation or script turns them on and off and checks them.

- **Room power**: an `input_boolean`, `input_select`, `select`, `switch`, `script` or `scene` your automation
  watches. For a select, set its on value (for example `Movie`) and off value.
- **Room status**: an entity that shows when everything is ready, for example a template binary sensor that is on
  only when every device is. Set its ready value if it isn't `on`.
- **Play, Resume and Turn on:** if the status isn't ready, Plex Center sets the power entity on, waits for the
  status to show ready (120 s by default), then wakes the TV and plays. If the room isn't ready in time, it says so
  and doesn't play. Without a status entity, it sets the power entity on and goes on.
- **Turn off** sets the power entity off, then puts the TV in standby.
- While the status shows its **starting** value (default `starting`), Plex Center waits without setting the power
  entity again; on its **failure** value (default `error`) it stops waiting and shows the room's `error`
  attribute. The card shows the room's progress while it starts.
- **The room turns the TV off** (option): Turn off only sets the power entity off.
- While the status shows ready, the TV counts as on.

With [AV Scenes](https://github.com/mkshb/hass-av-scenes): Room power = the room's **Select**, on value = the
activity's name (for example `Movie`), off value = `idle`; Room status = the room's **Sensor**, ready value
`active` (starting and failure values are AV Scenes' defaults).

```yaml
template:
  - binary_sensor:
      - name: Theater ready
        state: >
          {{ is_state('media_player.theater_shield', 'on') and is_state('media_player.jvc_projector', 'on') }}
```

## 📝 Notes

- **Other apps** (HBO Max, Prime Video …) show their poster when Plex Center can find the title, else the TV's
  screen capture (PiPup's when it works, else ADB's), else the app's logo or its name. Protected video (Prime
  Video) comes out black in a capture. Your own logos, by app id or name:

  ```yaml
  app_logos:
    Prime Video: /local/logos/prime-video.png
    com.disney.disneyplus: /local/logos/disney.png
  ```

- **Stop** sends Back, which leaves the Plex player for the title's page (the new Plex app ignores the Stop key).
- Plex plays a 30-second preview on a title's page; Plex Center doesn't treat it as playback.
- Works with the new Plex app for Android TV (2026), which no longer accepts remote control from Home Assistant.
- **Turning a TV off** uses ADB's sleep key or the Android TV Remote's Power key only, the same standby as the
  TV's remote, so Home Assistant can wake it again. A TV with neither has no Turn off in Plex Center (PiPup's turn
  off is a deep sleep on TCL Google TVs that only the remote wakes from).
- **When a TV is turned off** its apps are closed, but Plex keeps reporting the paused session. Plex Center reads
  the TV's power from the TV itself, remembers what was playing, and offers **Resume** (Watching now, Now playing
  and `plex_center.resume`): it turns the TV on, closes the screensaver and starts the title at Plex's saved
  position.

## Credits

The card's Home-row look and `$keyword` lines are adapted from
[upcoming-media-card](https://github.com/custom-cards/upcoming-media-card) (MIT). The Plex link formats and button IDs
were found by [Zaywest/ha-plex-shield-control](https://github.com/Zaywest/ha-plex-shield-control).

See [CHANGELOG.md](CHANGELOG.md) for what changed in each version.
