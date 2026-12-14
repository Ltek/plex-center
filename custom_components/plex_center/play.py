"""Playback on a TV: the routes proven in /shared/user/tv-tests (see PLAN.md)."""

from __future__ import annotations

import asyncio
import logging
import re
import time
from collections.abc import Awaitable, Callable
from typing import Any

import voluptuous as vol

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

from .const import (BTN_RESTART, BTN_WATCH, PLEX_PKG, TV_ADB, TV_NAME, TV_PIPUP, TV_PLEX, TV_POWER, TV_POWER_OFF, TV_POWER_ON,
                    TV_BUSY, TV_FAIL, TV_READY, TV_READY_S, TV_REMOTE, TV_ROOM_OFF, TV_SKIP_BACK, TV_SKIP_FWD, TV_STATUS, TV_USER, TV_VOLUME)
from .media import SAFE_LINK
from .tvs import room_ready, route_for, tv_on, tv_playing, values

_LOGGER = logging.getLogger(__name__)
_BUSY: set[str] = set()
PIPUP_WAIT = [30]   # seconds PiPup waits for Plex's Watch button (PiPup allows at most 30)


class Steps:
    """Debug log of a Play: one line per step with its time and the total (Enable debug logging on Plex Center)."""

    def __init__(self, tv: dict[str, Any], what: str) -> None:
        self.name, self.t0 = tv.get(TV_NAME) or tv.get("id") or "TV", time.monotonic()
        self.t, self.tv, self.what, self.lines = self.t0, tv, what, []
        _LOGGER.debug("plex_center play on %s: start %s", self.name, what)

    def mark(self, step: str) -> None:
        now = time.monotonic()
        _LOGGER.debug("plex_center play on %s: %-34s %5.1f s  (total %5.1f s)", self.name, step, now - self.t, now - self.t0)
        self.lines.append(f"{step} ({now - self.t:.1f} s)")
        self.t = now

    def note(self, line: str) -> None:
        """A line for Plex Center's log without a time (what was decided)."""
        self.lines.append(line)

    def log(self, hass: HomeAssistant, err: Exception | None = None) -> None:
        """One entry in Plex Center's log for the whole Play: every step, and the total."""
        from .eventlog import action  # noqa: PLC0415
        total = time.monotonic() - self.t0
        end = f"FAILED after {total:.0f} s: {err}" if err else f"done in {total:.0f} s"
        action(hass, self.tv, f"Play {self.what}", " · ".join([*self.lines, end]), ok=err is None)


def _tap(button: str) -> str:
    """Shell: tap a Plex button by its resource id (from a screen dump); 'none' when it isn't on screen."""
    return ("uiautomator dump /sdcard/plc.xml >/dev/null 2>&1; "
            f"b=$(grep -oE 'resource-id=\"{button}\"[^>]*bounds=\"[^\"]*\"' /sdcard/plc.xml | grep -oE '[0-9]+' | tail -4 | tr '\\n' ' '); "
            "if [ -z \"$b\" ]; then echo none; else set -- $b; input tap $(( ($1 + $3) / 2 )) $(( ($2 + $4) / 2 )); echo tapped; fi")


def _playing(hass: HomeAssistant, tv: dict[str, Any]) -> bool:
    """Something really plays: the TV is on and a player says so (a stale paused Plex session doesn't count)."""
    return tv_playing(hass, tv)


def _has(hass: HomeAssistant, entity_id: str | None) -> bool:
    return bool(entity_id and hass.states.get(entity_id))


def _name(tv: dict[str, Any]) -> str:
    return tv.get(TV_NAME) or "This TV"


async def _svc(hass: HomeAssistant, domain: str, service: str, data: dict[str, Any], entity_id: str) -> None:
    await hass.services.async_call(domain, service, {**data, "entity_id": entity_id}, blocking=True)


# ------------------------------------------------------------------------------------------- room power (optional)

SELECTS = ("input_select", "select")
ON_ONLY = ("script", "scene")


def _room_value(tv: dict[str, Any], on: bool) -> str:
    return str(tv.get(TV_POWER_ON if on else TV_POWER_OFF) or ("on" if on else "off"))


def _room_is(hass: HomeAssistant, tv: dict[str, Any], on: bool) -> bool:
    st = hass.states.get(tv.get(TV_POWER) or "")
    return bool(st) and st.state == _room_value(tv, on)


async def set_room(hass: HomeAssistant, tv: dict[str, Any], on: bool) -> bool:
    """Set the TV's power entity on / off (your automation turns the room's devices on or off). False if it can't."""
    ent = tv.get(TV_POWER)
    if not ent or not hass.states.get(ent):
        return False
    domain = ent.split(".", 1)[0]
    if domain in SELECTS:
        await hass.services.async_call(domain, "select_option", {"entity_id": ent, "option": _room_value(tv, on)}, blocking=True)
    elif domain in ON_ONLY:
        if not on:
            return False
        await hass.services.async_call(domain, "turn_on", {"entity_id": ent}, blocking=True)
    else:
        await hass.services.async_call("homeassistant", "turn_on" if on else "turn_off", {"entity_id": ent}, blocking=True)
    return True


async def ensure_ready(hass: HomeAssistant, tv: dict[str, Any], *, poll: float = 1.0) -> None:
    """Before playing or turning on: if the TV has a status entity that isn't ready, set its power entity on and wait
    until the status says ready (up to ready_wait seconds). Without a status entity, just set the power entity on."""
    ready, ent = room_ready(hass, tv), tv.get(TV_POWER)
    if ready or (ready is None and not ent):
        return
    if ready is None:   # no status entity: set the power entity on (unless it already is), then go on
        if (tv_on(hass, tv) is False) if ent.split(".", 1)[0] in ON_ONLY else not _room_is(hass, tv, True):
            await set_room(hass, tv, True)
        return
    busy, fail = values(tv.get(TV_BUSY), "starting"), values(tv.get(TV_FAIL), "error")
    state = lambda: (hass.states.get(tv[TV_STATUS]).state if hass.states.get(tv[TV_STATUS]) else None)  # noqa: E731
    if ent and state() not in busy:   # already starting (by a wall button, another Play): just wait
        await set_room(hass, tv, True)
    wait = float(tv.get(TV_READY_S) or 120)
    waited, moved = 0.0, state() not in fail   # a failure left over from last time doesn't count until it changes
    while waited < wait:
        await asyncio.sleep(poll)
        waited += poll
        if room_ready(hass, tv):
            await asyncio.sleep(min(2.0, poll * 2))   # let the TV's players catch up
            return
        now = state()
        if now in fail and (moved or waited >= 10):
            raise HomeAssistantError(f"{_name(tv)} didn't start: {_room_error(hass, tv) or now}")
        moved = moved or now not in fail
    st = hass.states.get(tv[TV_STATUS])
    raise HomeAssistantError(f"{_name(tv)} isn't ready after {int(wait)} s ({tv[TV_STATUS]} is {st.state if st else 'missing'}, "
                             f"waiting for {tv.get(TV_READY) or 'on'})")


async def _players_back(hass: HomeAssistant, tv: dict[str, Any]) -> None:
    """The room just came on: up to 30 s for the TV's players, PiPup first when the TV has one (right after waking,
    ADB is there before PiPup, and its Start over is a guess at the screen)."""
    from .tvs import pipup_ready  # noqa: PLC0415
    for _ in range(60):
        if (pipup_ready(hass, tv.get(TV_PIPUP)) if tv.get(TV_PIPUP) else route_for(hass, tv) is not None):
            return
        await asyncio.sleep(0.5)


async def _adb_tapped(hass: HomeAssistant, adb: str, shell: str) -> bool:
    """Run a tap command through ADB and read its answer ("tapped" / "none")."""
    try:
        await _svc(hass, "androidtv", "adb_command", {"command": shell}, adb)
    except HomeAssistantError:
        return False
    st = hass.states.get(adb)
    out = str((st.attributes if st else {}).get("adb_response") or "")
    return "tapped" in out


ROUTE_NAMES = {"pipup": "PiPup", "open": "PiPup (open the page only)", "adb": "ADB", "plex": "the Plex player"}


def _room_plan(hass: HomeAssistant, tv: dict[str, Any], av: dict[str, Any] | None, start_room: bool) -> str:
    """What Play does about the room, for the log (so "it didn't turn the system on" can be told apart)."""
    ent, status = tv.get(TV_POWER), tv.get(TV_STATUS)
    if not start_room:
        return "left alone (start_room off)"
    if ent or status:
        st = hass.states.get(ent or "")
        return (f"own Room power {ent or '—'} is {st.state if st else 'missing'}"
                + (f", Room status {status}" if status else "") + " (Easy AV Control isn't used: the TV's own Room power wins)")
    if av:
        from . import avcontrol  # noqa: PLC0415
        coord = avcontrol._find(hass, av)
        rt = coord.runtime(av["room"]) if coord else None
        acts = ", ".join(a["id"] for a in av.get("activities") or [])
        return (f"Easy AV Control {av.get('name') or av['room']} is {getattr(rt, 'state', 'not found')}"
                f"{' (' + str(rt.activity) + ')' if getattr(rt, 'activity', None) else ''}; activities for this TV: {acts or 'none'}")
    from . import avcontrol  # noqa: PLC0415
    info = avcontrol.room_for(hass, tv)
    if tv.get(avcontrol.TV_AV_PLAY) is False:
        return "not turned on (Play turns the room on is off for this TV)"
    if not info.get("available"):
        return "none (no Room power entity, and Easy AV Control isn't set up)"
    if info.get("candidates"):
        return "none: several Easy AV rooms match this TV (" + ", ".join(c["name"] for c in info["candidates"]) + "): pick one in the TV's settings"
    return f"none: no Easy AV Control room uses this TV's players (how: {info.get('how') or 'devices / area'})"


def _room_error(hass: HomeAssistant, tv: dict[str, Any]) -> str:
    """The reason a room gives for a failed start (an `error` / `reason` attribute, e.g. AV Scenes' sensor)."""
    st = hass.states.get(tv.get(TV_STATUS) or "")
    at = st.attributes if st else {}
    return str(at.get("error") or at.get("reason") or at.get("message") or "")


# ------------------------------------------------------------------------------------------- power

async def power_on(hass: HomeAssistant, tv: dict[str, Any]) -> None:
    """Turn the TV on: its room first (power / status entities), then PiPup, Android TV Remote or ADB's wake key."""
    await ensure_ready(hass, tv)
    pip, rem, adb = tv.get(TV_PIPUP), tv.get(TV_REMOTE), tv.get(TV_ADB)
    if (via := mapped(tv, "wake")) != "auto":
        await _forced(hass, tv, via, "power_on", None)
        return
    if _has(hass, pip):
        await _svc(hass, "media_player", "turn_on", {}, pip)
    elif _has(hass, rem):
        await _svc(hass, "media_player", "turn_on", {}, rem)
    elif _has(hass, adb):
        await _svc(hass, "androidtv", "adb_command", {"command": "input keyevent KEYCODE_WAKEUP"}, adb)
    else:
        raise HomeAssistantError(f"{_name(tv)} has no player that can turn it on")


async def power_off(hass: HomeAssistant, tv: dict[str, Any]) -> None:
    """Turn the TV off the way its remote does (standby), so it can be woken again from Home Assistant.

    Only ADB's sleep key or the Android TV Remote's Power key. Never media_player.turn_off on PiPup, Cast or
    Plex: on TCL Google TVs PiPup's turn off is a deep sleep that nothing but the remote wakes from.
    """
    adb, rem = tv.get(TV_ADB), tv.get(TV_REMOTE)
    room = await set_room(hass, tv, False)   # the room's automation turns its devices off
    if room and tv.get(TV_ROOM_OFF):
        return                                 # the room turns the TV off in its own order
    if (via := mapped(tv, "sleep")) != "auto":
        await _forced(hass, tv, via, "power_off", None)
        return
    if _has(hass, adb):
        await _svc(hass, "androidtv", "adb_command", {"command": "input keyevent KEYCODE_SLEEP"}, adb)
    elif _has(hass, rem):
        await _svc(hass, "media_player", "turn_off", {}, rem)
    elif not room:
        raise HomeAssistantError(f"{_name(tv)} can only be turned off with its remote (Plex Center needs its ADB or Android TV Remote player)")


def can_power_off(tv: dict[str, Any]) -> bool:
    room = tv.get(TV_POWER)
    return bool(tv.get(TV_ADB) or tv.get(TV_REMOTE) or (room and room.split(".", 1)[0] not in ON_ONLY))


def _slow_page(err: Exception) -> bool:
    """PiPup opened Plex but the button wasn't on its page in time: "launched, but action-button-watch not found in
    com.plexapp.android within 30 s"."""
    m = str(err)
    return "launched" in m and "not found" in m and "within" in m


async def wake(hass: HomeAssistant, tv: dict[str, Any], tries: int = 40, steps: Steps | None = None) -> bool:
    """Make the TV ready for a title: on, screensaver closed, no 'not responding' box. True if it was off."""
    mark = steps.mark if steps else (lambda _s: None)
    was_off = tv_on(hass, tv) is False
    if was_off:
        await power_on(hass, tv)
        mark("turn on sent")
        for _ in range(tries):          # up to ~20 s for its players to say on
            await asyncio.sleep(0.5)
            if tv_on(hass, tv):
                break
        mark("TV says on" if tv_on(hass, tv) else "TV still not on (gave up waiting)")
        await asyncio.sleep(2)
        mark("settle after turning on")
    if not was_off and _playing(hass, tv):
        return was_off
    pip, adb = tv.get(TV_PIPUP), tv.get(TV_ADB)
    if _has(hass, adb):   # wake key closes the screensaver without pressing anything; then close system boxes
        await _svc(hass, "androidtv", "adb_command",
                   {"command": "input keyevent KEYCODE_WAKEUP; am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS"}, adb)
        mark("ADB wake + close dialogs")
    elif _has(hass, pip):  # PiPup's turn on also closes the screensaver
        await _svc(hass, "media_player", "turn_on", {}, pip)
        mark("PiPup turn on (wake)")
    return was_off


async def open_app(hass: HomeAssistant, tv: dict[str, Any], rec: dict[str, Any]) -> None:
    """Best effort for another app (HBO Max, Netflix ...): wake the TV, open the app, press Play.

    These apps can't be told which title to play; if the TV closed the app, it opens on its home screen."""
    pkg = str(rec.get("app_id") or "")
    if not re.match(r"^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$", pkg):
        raise HomeAssistantError(f"Plex Center doesn't know how to open {rec.get('app') or 'that app'} on {_name(tv)}")
    pip, adb = tv.get(TV_PIPUP), tv.get(TV_ADB)
    await wake(hass, tv)
    if _has(hass, pip):
        await _svc(hass, "pipup", "launch_app", {"package": pkg}, pip)
    elif _has(hass, adb):
        await _svc(hass, "androidtv", "adb_command", {"command": f"monkey -p {pkg} -c android.intent.category.LAUNCHER 1"}, adb)
    else:
        raise HomeAssistantError(f"{_name(tv)} needs PiPup or ADB to open {rec.get('app') or 'that app'}")
    await asyncio.sleep(8)
    try:
        await _svc(hass, "media_player", "media_play", {}, pip if _has(hass, pip) else adb)
    except HomeAssistantError:
        pass


async def start(hass: HomeAssistant, tv: dict[str, Any], item: dict[str, Any], mode: str = "play",
                activity: str | None = None, start_room: bool = True, back_first: bool = True,
                from_start: Callable[[], Awaitable[None]] | None = None) -> str:
    """Start an item on a TV. mode: play (Watch / Resume) | restart (Start over). Returns the route used.
    from_start (restart): sets the item's saved position on the Plex server to 0, used when the page has no Start
    over button to press (Watch / OK would resume a partly watched title otherwise).
    With an Easy AV Control room (and no room hook of its own), the room is turned on first: `activity` picks which
    (else the only / default one that uses the TV); start_room=False skips it.
    start_room=False also leaves the TV's own Room power / Room status entity alone (for tests: only the TV plays).
    back_first=False (Demos): open the title over what's on screen (a paused clip's last frame stays until the next
    one starts), without pressing Back first; Back only when that doesn't work."""
    link = item.get("link")
    if not link or not SAFE_LINK.match(link):
        raise HomeAssistantError("This title has no Plex link")
    from . import avcontrol  # noqa: PLC0415
    label = {"restart": "Start over"}.get(mode, "Resume" if item.get("offset") else "Play")
    steps = Steps(tv, f"{item.get('title') or item.get('key')} ({label})")
    try:
        av = avcontrol.applies(hass, tv) if start_room else None
        steps.note(f"Room: {_room_plan(hass, tv, av, start_room)}")
        if av and await avcontrol.ensure_on(hass, tv, av, item.get("title") or "", activity):
            steps.mark(f"Easy AV Control {av.get('name') or av.get('room')} turned on")
            await _players_back(hass, tv)
            steps.mark("players back")
            steps.mark(await avcontrol.wait_picture(hass, av))
        route = route_for(hass, tv)
        if route is None:
            raise HomeAssistantError(f"{tv.get(TV_NAME) or 'This TV'} has no usable player (PiPup, ADB or Plex)")
    except Exception as err:
        steps.log(hass, err)
        raise
    key = tv.get(TV_PIPUP) or tv.get(TV_ADB) or tv.get(TV_PLEX)
    if key in _BUSY:
        raise HomeAssistantError("Still starting the last title on this TV")
    _BUSY.add(key)
    try:
        if (tv.get(TV_POWER) or tv.get(TV_STATUS)) and start_room:
            was = room_ready(hass, tv)
            await ensure_ready(hass, tv)   # a room (theater) first: its power entity, then wait for its status
            steps.mark("room ready")
            if was is False:
                await _players_back(hass, tv)
                route = route_for(hass, tv) or route
                steps.mark("players back")
        steps.note(f"Route: {ROUTE_NAMES.get(route, route)}")
        if route == "plex":
            payload = {"plex_key": int(item["key"]), **({"username": tv[TV_USER]} if tv.get(TV_USER) else {}),
                       **({"offset": 0} if mode == "restart" else {"resume": True})}
            import json  # noqa: PLC0415

            await _svc(hass, "media_player", "play_media", {"media_content_type": item.get("type") or "movie",
                                                            "media_content_id": "plex://" + json.dumps(payload)}, tv[TV_PLEX])
            steps.mark("Plex remote: play_media")
        elif route in ("pipup", "open"):
            pip = tv[TV_PIPUP]
            was_off = await wake(hass, tv, steps=steps)
            over = not was_off and _playing(hass, tv)   # something on screen (the TV closed its apps in standby)

            async def back() -> None:
                await _svc(hass, "pipup", "send_key", {"key": "back"}, pip)
                await asyncio.sleep(1.5)
                steps.mark("Back (something was playing)")
            if over and back_first:
                await back()
            data = {"package": PLEX_PKG, "uri": link}
            if route == "open":
                await _svc(hass, "pipup", "launch_app", data, pip)
                steps.mark("PiPup opened the title")
            else:
                async def launch(button: str) -> None:
                    try:
                        try:
                            await _svc(hass, "pipup", "launch_app", {**data, "click": button, "method": "ok", "wait": PIPUP_WAIT[0]}, pip)
                        except (vol.Invalid, HomeAssistantError) as err:   # PiPup's limit for "wait": use it, try again
                            m = re.search(r"at most (\d+)\D*'?wait", str(err))
                            if not m or int(m.group(1)) >= PIPUP_WAIT[0]:
                                if isinstance(err, HomeAssistantError):
                                    raise
                                raise HomeAssistantError(str(err)) from err
                            PIPUP_WAIT[0] = int(m.group(1))
                            await _svc(hass, "pipup", "launch_app", {**data, "click": button, "method": "ok", "wait": PIPUP_WAIT[0]}, pip)
                    except HomeAssistantError as err:
                        steps.mark(f"PiPup open + press {button.rsplit('-', 1)[-1]} FAILED: {err}")
                        raise
                    steps.mark(f"PiPup open + press {button.rsplit('-', 1)[-1]}")

                async def launch_retry(button: str) -> None:
                    try:
                        await launch(button)
                    except HomeAssistantError as err:
                        if _slow_page(err):
                            # Plex opened the title but its page took longer than PiPup waits (more than 30 s on the
                            # TCLs, cold or not): open it again and press, now that the page has loaded
                            steps.mark("the title page was slow: open it again and press")
                            try:
                                await launch(button)
                                return
                            except HomeAssistantError as err2:
                                if _slow_page(err2):
                                    raise HomeAssistantError(f"Plex opened the title on {_name(tv)} but its "
                                                             f"{button.rsplit('-', 1)[-1]} button didn't show (twice). Try again.") from err2
                                raise
                        if "not on screen" not in str(err):
                            raise
                        # Plex opened behind the screensaver (or was slow to start): Home closes it, then once more
                        await _svc(hass, "pipup", "send_key", {"key": "home"}, pip)
                        await asyncio.sleep(2)
                        steps.mark("Home (screensaver?), then retry")
                        try:
                            await launch(button)
                        except HomeAssistantError as err2:
                            if "not on screen" in str(err2):
                                raise HomeAssistantError(f"Plex didn't open on {_name(tv)}. Try again.") from err2
                            raise

                async def launch_first(button: str) -> None:
                    """Over the paused player (back_first=False): if the title doesn't open there, Back, then again."""
                    if not (over and not back_first):
                        await launch_retry(button)
                        return
                    try:
                        await launch(button)
                        steps.mark("opened over the paused player")
                    except HomeAssistantError:
                        await back()
                        await launch_retry(button)

                try:
                    await launch_first(BTN_RESTART if mode == "restart" else BTN_WATCH)
                except HomeAssistantError as err:
                    # Never started: no Restart button on the page; Watch starts from the beginning anyway.
                    # Or the title isn't partly watched any more (played to its end: only Watch shows): Watch.
                    if mode == "restart" and "not on screen" not in str(err) and "didn't open" not in str(err) \
                            and ("404" in str(err) or "not found" in str(err).lower()):
                        if from_start and item.get("offset"):   # partly watched: Watch would resume, so 0 first
                            await from_start()
                            steps.mark("no Start over button: position set to 0, then Watch")
                        await launch_retry(BTN_WATCH)
                    elif mode == "restart" and "didn't open" in str(err) and not item.get("offset"):
                        steps.mark("no Play from start button: Watch")
                        await launch(BTN_WATCH)
                    else:
                        raise
        else:  # adb
            adb = tv[TV_ADB]
            cmd = lambda c: _svc(hass, "androidtv", "adb_command", {"command": c}, adb)  # noqa: E731
            was_off = await wake(hass, tv, steps=steps)
            if not was_off and _playing(hass, tv) and back_first:
                await cmd("input keyevent KEYCODE_BACK")
                await asyncio.sleep(1.5)
                steps.mark("ADB Back (something was playing)")
            await cmd(f"input keyevent KEYCODE_WAKEUP; am start -a android.intent.action.VIEW -d '{link}' {PLEX_PKG}")
            steps.mark("ADB open the title")
            await asyncio.sleep(7)
            if mode == "restart":
                tapped = False
                for n in range(4):   # the page can be slow right after the TV woke: look for the button again
                    tapped = await _adb_tapped(hass, adb, _tap(BTN_RESTART))
                    if tapped:
                        break
                    await asyncio.sleep(2.5)
                if tapped:
                    steps.mark(f"wait 7 s + ADB press Start over (try {n + 1})")
                else:
                    if from_start:
                        await from_start()   # OK presses Resume / Watch: from the start because the position is 0 now
                    await cmd("input keyevent KEYCODE_DPAD_CENTER")
                    steps.mark("no Start over button: position set to 0, OK" if from_start else "no Start over button: OK")
            else:
                await cmd("input keyevent KEYCODE_DPAD_CENTER")
                steps.mark("wait 7 s + ADB press OK")
                await asyncio.sleep(10)
                if not _playing(hass, tv):   # the page was still loading: one more OK
                    await cmd("input keyevent KEYCODE_DPAD_CENTER")
                    steps.mark("wait 10 s, not playing: OK again")
                else:
                    steps.mark("wait 10 s: playing")
        steps.log(hass)
        return route
    except Exception as err:
        steps.log(hass, err)
        raise
    finally:
        _BUSY.discard(key)


def _no_session(err: Exception) -> bool:
    """PiPup can't seek: the app publishes no media session (Plex on the SHIELD), or none is playing."""
    return bool(re.search(r"no media session|nothing is playing", str(err), re.I))


def position(hass: HomeAssistant, tv: dict[str, Any]) -> float | None:
    """Where playback is now (seconds): from the TV's Plex player, else PiPup / ADB, moved on while playing."""
    from datetime import datetime  # noqa: PLC0415

    for ent in (tv.get(TV_PLEX), tv.get(TV_PIPUP), tv.get(TV_ADB)):
        st = ent and hass.states.get(ent)
        pos = st and st.attributes.get("media_position")
        if st and pos is not None and st.state in ("playing", "paused", "buffering"):
            pos = float(pos)
            at = st.attributes.get("media_position_updated_at")
            if st.state == "playing" and at:
                try:
                    when = at if isinstance(at, datetime) else datetime.fromisoformat(str(at))
                    pos += max(0.0, (datetime.now(when.tzinfo) - when).total_seconds())
                except (TypeError, ValueError):
                    pass
            return pos
    return None


_SEEK_LOCKS: dict[str, asyncio.Lock] = {}


def skip_plan(delta: float, fwd: float, back: float, cap: int = 180) -> tuple[int, int]:
    """Fast forward and Rewind presses that land nearest `delta` seconds, with the fewest presses: a +10 with skips of
    30 / 10 is one Fast forward and two Rewinds."""
    best = (abs(delta), 0, 0, 0)
    for a in range(0, min(cap, int(max(0.0, delta) // fwd) + 3) + 1):
        b = max(0, round((a * fwd - delta) / back))
        if a + b > cap:
            continue
        cand = (abs(a * fwd - b * back - delta), a + b, a, b)
        if cand < best:
            best = cand
    return best[2], best[3]


_SEEK_LOCKS: dict[str, asyncio.Lock] = {}
_LAST_SEEK: dict[str, tuple[float, float]] = {}   # no longer used: a seek reads where playback really is (seek_checked)


def _remote_entity(hass: HomeAssistant, tv: dict[str, Any]) -> str | None:
    """The Android TV Remote's remote.* entity for the TV (beside its media player): it sends keys in about 0.1 s."""
    mp = tv.get(TV_REMOTE)
    if not mp or not hass.states.get(mp):
        return None
    from homeassistant.helpers import entity_registry as er  # noqa: PLC0415

    reg = er.async_get(hass)
    ent = reg.async_get(mp)
    if not ent or not ent.device_id:
        return None
    for e in er.async_entries_for_device(reg, ent.device_id):
        st = e.domain == "remote" and hass.states.get(e.entity_id)
        if st and st.state not in ("unavailable", "unknown"):
            return e.entity_id
    return None


# TVs where PiPup's play / pause / seek are accepted but do nothing (the SHIELD: its PiPup player may still report
# the playback). Learned from the first command that had to be sent again, kept across restarts.
_KEYS_KEY = "plex_center_keys_first"


async def async_load_keys_first(hass: HomeAssistant) -> None:
    from homeassistant.helpers.storage import Store  # noqa: PLC0415
    store = Store(hass, 1, "plex_center.keys_first")
    hass.data[_KEYS_KEY + "_store"] = store
    hass.data[_KEYS_KEY] = set(((await store.async_load()) or {}).get("tvs", []))


def keys_first(hass: HomeAssistant, tv: dict[str, Any]) -> bool:
    return _tv_key(tv) in hass.data.get(_KEYS_KEY, set())


def learn_keys_first(hass: HomeAssistant, tv: dict[str, Any], why: str) -> None:
    got = hass.data.setdefault(_KEYS_KEY, set())
    if _tv_key(tv) in got:
        return
    got.add(_tv_key(tv))
    store = hass.data.get(_KEYS_KEY + "_store")
    if store:
        store.async_delay_save(lambda: {"tvs": sorted(hass.data.get(_KEYS_KEY, set()))}, 5)
    from .eventlog import record  # noqa: PLC0415
    record(hass, tv, "playback route", f"PiPup's {why} did nothing on this TV: the media keys are sent at once from now on "
           "(the Android TV Remote, else ADB)", handled="learned")


def media_session(hass: HomeAssistant, tv: dict[str, Any]) -> bool:
    """PiPup's player reports what plays: the app shares its playback with Android (PiPup's play / pause / seek
    work). The Plex app on the SHIELD doesn't: PiPup stays "on" while it plays."""
    st = tv.get(TV_PIPUP) and hass.states.get(tv[TV_PIPUP])
    return bool(st) and st.state in ("playing", "paused", "buffering")


REMOTE_KEYS = {"media_play": "MEDIA_PLAY", "media_pause": "MEDIA_PAUSE", "media_play_pause": "MEDIA_PLAY_PAUSE",
               "fast_forward": "MEDIA_FAST_FORWARD", "rewind": "MEDIA_REWIND", "back": "BACK", "home": "HOME"}


# ------------------------------------------------------------------------- command mapping (per TV)
CMD_MAP = "cmd_map"   # TV setting: {action group: via}; a group not in it is "auto"
CMD_ACTIONS: dict[str, tuple[str, tuple[str, ...]]] = {   # group: (name, the integrations it can go through)
    "playpause": ("Pause / Play", ("remote", "adb", "pipup", "plex")),
    "stop": ("Stop (Back)", ("remote", "adb", "pipup", "plex")),
    "home": ("Home", ("remote", "adb", "pipup")),
    "jump": ("Jump ±10 / ±30", ("remote", "adb", "pipup", "plex")),
    "seek": ("Seek (the seek bar)", ("remote", "adb", "pipup", "plex")),
    "wake": ("Wake", ("remote", "adb", "pipup")),
    "sleep": ("Sleep (standby)", ("remote", "adb", "pipup")),
    "volume": ("Volume / Mute", ("remote", "adb", "pipup", "plex")),
}
VIA_NAMES = {"auto": "Auto", "remote": "Android TV Remote", "adb": "ADB", "pipup": "PiPup", "plex": "Plex player"}
ACTION_GROUP = {"play": "playpause", "pause": "playpause", "play_pause": "playpause", "stop": "stop", "home": "home",
                "skip": "jump", "seek": "seek", "power_on": "wake", "power_off": "sleep",
                "volume_up": "volume", "volume_down": "volume", "volume_set": "volume", "mute": "volume"}


def mapped(tv: dict[str, Any], group: str) -> str:
    """The integration a TV's settings send `group` through ("auto": Plex Center's own choice)."""
    v = (tv.get(CMD_MAP) or {}).get(group)
    return v if v in CMD_ACTIONS.get(group, ("", ()))[1] else "auto"


def check_cmd_map(value: Any) -> dict[str, str]:
    """A command mapping from the editor, checked (ValueError); "auto" entries are dropped."""
    if value in (None, "", {}):
        return {}
    if not isinstance(value, dict):
        raise ValueError("cmd_map must be a mapping")
    out = {}
    for g, v in value.items():
        if g not in CMD_ACTIONS:
            raise ValueError(f"{g} isn't a command")
        if v in (None, "", "auto"):
            continue
        if v not in CMD_ACTIONS[g][1]:
            raise ValueError(f"{CMD_ACTIONS[g][0]} can't go through {VIA_NAMES.get(v, v)}")
        out[g] = v
    return out


def _vias(hass: HomeAssistant, tv: dict[str, Any]) -> dict[str, bool]:
    from .tvs import plex_remote_ok  # noqa: PLC0415
    return {"remote": bool(tv.get(TV_REMOTE)), "adb": bool(tv.get(TV_ADB)), "pipup": bool(tv.get(TV_PIPUP)),
            "plex": plex_remote_ok(hass, tv.get(TV_PLEX))}


def describe_commands(hass: HomeAssistant, tv: dict[str, Any]) -> list[dict[str, Any]]:
    """Each command group: what Auto uses on this TV now, what it's set to, and the integrations it can use."""
    route, have = route_for(hass, tv), _vias(hass, tv)
    rem, adb, pip = have["remote"] and bool(_remote_entity(hass, tv)), have["adb"], route in ("pipup", "open")
    keys = rem or adb
    fast = "Android TV Remote" if rem else "ADB"
    learned = keys_first(hass, tv)
    via_pipup = (f"{fast} keys (learned: PiPup's don't take here)" if learned and keys else
                 f"PiPup; {fast} keys when PiPup can't see the playback" if keys else "PiPup")
    on_room = " (the room first)" if tv.get(TV_POWER) or tv.get(TV_STATUS) else ""
    if rem:   # the Android TV Remote first
        via_pipup = "Android TV Remote (ADB if it doesn't take)"
    auto = {
        "playpause": via_pipup if pip else "ADB" if route == "adb" else "Plex player" if route == "plex" else "—",
        "stop": ("Android TV Remote Back" if rem else via_pipup.replace("keys", "Back") if pip else "ADB Back" if route == "adb" else "Plex player" if route == "plex" else "—"),
        "home": "Android TV Remote" if rem else "PiPup (ADB if refused)" if pip else "ADB" if route == "adb" else "—",
        "jump": (f"{fast} keys, 1–2 presses" if rem or pip and (learned or keys) else "PiPup seek" if pip else "ADB keys" if route == "adb"
                 else "Plex player" if route == "plex" else "—"),
        "seek": ("ADB: every press in one command" if adb and (learned or pip or route == "adb") else
                 "Android TV Remote presses" if rem else "PiPup seek" if pip else "Plex player" if route == "plex" else "—"),
        "wake": ("PiPup" if have["pipup"] else "Android TV Remote" if rem else "ADB wake key" if adb else "—") + on_room,
        "sleep": ("ADB sleep key" if adb else "Android TV Remote" if rem else "—") + (" (the room first)" if tv.get(TV_POWER) else ""),
        "volume": (f"Volume player {tv[TV_VOLUME]}" if tv.get(TV_VOLUME) else "PiPup" if have["pipup"] else "ADB keys" if adb else
                   "Plex player" if have["plex"] else "—"),
    }
    return [{"id": g, "name": name, "auto": auto[g], "set": mapped(tv, g),
             "choices": [v for v in vias if have.get(v)]} for g, (name, vias) in CMD_ACTIONS.items()]


async def _forced(hass: HomeAssistant, tv: dict[str, Any], via: str, action: str, value: float | None) -> None:
    """A command sent through the integration the TV's command mapping names for it."""
    group = ACTION_GROUP[action]
    playing = any(v[0] == "playing" for v in _snap(hass, tv).values())
    if action == "play_pause":
        action = "pause" if playing else "play"
    keycode = {"play": "MEDIA_PLAY", "pause": "MEDIA_PAUSE", "stop": "BACK", "home": "HOME",
               "volume_up": "VOLUME_UP", "volume_down": "VOLUME_DOWN", "mute": "VOLUME_MUTE"}.get(action)
    if group in ("jump", "seek") and via in ("remote", "adb"):
        pos = position(hass, tv)
        if pos is None:
            raise HomeAssistantError(f"{_name(tv)}: can't jump, the Plex app isn't saying where it is")
        move = float(value or 0) if action == "skip" else max(0.0, float(value or 0)) - pos

        async def press(k: str) -> None:
            if via == "adb":
                await _svc(hass, "androidtv", "adb_command", {"command": "input keyevent KEYCODE_" + REMOTE_KEYS[k]}, tv[TV_ADB])
            else:
                await _svc(hass, "remote", "send_command", {"command": REMOTE_KEYS[k]}, _remote_entity(hass, tv))
        if action == "seek":
            await seek_checked(hass, tv, max(0.0, float(value or 0)), press)
        else:
            await _skip_keys(hass, tv, press, move, pos)
        return
    if via == "remote":
        rem = _remote_entity(hass, tv)
        if group == "wake":
            await _svc(hass, "media_player", "turn_on", {}, tv[TV_REMOTE])
        elif group == "sleep":
            await _svc(hass, "media_player", "turn_off", {}, tv[TV_REMOTE])
        elif keycode and rem:
            await _svc(hass, "remote", "send_command", {"command": keycode}, rem)
        else:
            raise HomeAssistantError(f"{_name(tv)}: the Android TV Remote can't do {action} (is its remote entity there?)")
    elif via == "adb":
        code = {"wake": "WAKEUP", "sleep": "SLEEP"}.get(group) or keycode
        if not code:
            raise HomeAssistantError(f"{_name(tv)}: ADB can't do {action}")
        await _svc(hass, "androidtv", "adb_command", {"command": f"input keyevent KEYCODE_{code}"}, tv[TV_ADB])
    elif via == "pipup":
        pip = tv[TV_PIPUP]
        if group == "playpause":
            await _svc(hass, "media_player", f"media_{action}", {}, pip)
        elif action in ("stop", "home"):
            await _svc(hass, "pipup", "send_key", {"key": "back" if action == "stop" else "home"}, pip)
        elif action == "skip":
            await _svc(hass, "pipup", "seek", {"offset": float(value or 0)}, pip)
        elif action == "seek":
            await _svc(hass, "media_player", "media_seek", {"seek_position": max(0.0, float(value or 0))}, pip)
        elif group == "wake":
            await _svc(hass, "media_player", "turn_on", {}, pip)
        elif group == "sleep":   # the sleep key (standby), never PiPup's turn off (a deep sleep)
            await _svc(hass, "pipup", "send_key", {"key": "sleep"}, pip)
        elif action == "volume_set":
            await _svc(hass, "media_player", "volume_set", {"volume_level": max(0.0, min(1.0, float(value or 0)))}, pip)
        elif action == "mute":
            st = hass.states.get(pip)
            await _svc(hass, "media_player", "volume_mute", {"is_volume_muted": not bool(st and st.attributes.get("is_volume_muted"))}, pip)
        else:
            await _svc(hass, "media_player", action, {}, pip)
    elif via == "plex":
        ent = tv[TV_PLEX]
        if group == "playpause" or action == "stop":
            await _svc(hass, "media_player", f"media_{action}", {}, ent)
        elif action in ("skip", "seek"):
            st = hass.states.get(ent)
            pos = float((st and st.attributes.get("media_position")) or 0)
            to = pos + float(value or 0) if action == "skip" else float(value or 0)
            await _svc(hass, "media_player", "media_seek", {"seek_position": max(0.0, to)}, ent)
        elif action in ("volume_up", "volume_down"):
            await _svc(hass, "media_player", action, {}, ent)
        else:
            raise HomeAssistantError(f"{_name(tv)}: the Plex player can't do {action}")


def _tv_key(tv: dict[str, Any]) -> str:
    return tv.get(TV_NAME) or tv.get(TV_PIPUP) or tv.get(TV_ADB) or ""


async def _skip_keys(hass: HomeAssistant, tv: dict[str, Any], key, delta: float, start: float | None = None) -> None:
    """Move by `delta` seconds with Fast forward / Rewind presses (each skips as far as the Plex app is set to),
    mixed to land as near as possible. With ADB every press goes in one command; else one PiPup key at a time.
    One seek at a time per TV, so presses never interleave."""
    fwd, back = float(tv.get(TV_SKIP_FWD) or 30), float(tv.get(TV_SKIP_BACK) or 10)
    a, b = skip_plan(delta, fwd, back)
    if not a and not b:
        return
    async with _SEEK_LOCKS.setdefault(_tv_key(tv), asyncio.Lock()):
        adb = tv.get(TV_ADB)
        presses = ["fast_forward"] * a + ["rewind"] * b
        rem = _remote_entity(hass, tv)
        adb_ok = _has(hass, adb) and hass.states.get(adb).state not in ("off", "unavailable")
        via = mapped(tv, "seek" if len(presses) > 2 else "jump")
        # One or two presses: the Android TV Remote (fastest). More (a seek): one ADB command with every press,
        # which the Plex app takes in full; spaced presses from the Remote get dropped (.167–.170).
        use_rem = rem and (via == "remote" or (via != "adb" and (len(presses) <= 2 or not adb_ok)))
        if use_rem:
            await _svc(hass, "remote", "send_command", {"command": [REMOTE_KEYS[k] for k in presses], "delay_secs": 0.3}, rem)
        elif adb_ok:
            codes = [{"fast_forward": "KEYCODE_MEDIA_FAST_FORWARD", "rewind": "KEYCODE_MEDIA_REWIND"}[k] for k in presses]
            for i in range(0, len(codes), 60):   # Android's input takes many key codes at once
                await _svc(hass, "androidtv", "adb_command", {"command": "input keyevent " + " ".join(codes[i:i + 60])}, adb)
        else:
            for i, k in enumerate(presses):
                await key(k)
                if i < len(presses) - 1:
                    await asyncio.sleep(0.12)


# ---------------------------------------------------------------- a checked seek
SEEK_ROUNDS = 4          # at most this many plans, each from where playback really is
SEEK_GROUP = 3           # presses sent together (Plex gathers quick presses into one scrub)
SEEK_GAP_S = 1.0         # between groups, so Plex commits each scrub
SEEK_POLLS = 6           # after a round: up to this many reads, 2 s apart, for the new position
SEEK_SETTLE_S = 2.5      # … the first one this long after the last press (Plex applies the last scrub late)


def seek_round(delta: float, fwd: float, back: float, cap: int = 180) -> tuple[int, int]:
    """One round of a checked seek: presses in ONE direction (Plex ignored a group that mixed Fast forward and
    Rewind), none when it's within one small step already."""
    if abs(delta) <= min(fwd, back):
        return 0, 0
    if delta > 0:
        return min(cap, max(1, round(delta / fwd))), 0
    return 0, min(cap, max(1, round(-delta / back)))
_SEEK_GEN: dict[str, int] = {}
SEEK_RESULT: dict[str, dict[str, Any]] = {}   # tv → the last checked seek's result (plex_center.control returns it)


def _markers_of(hass: HomeAssistant, tv: dict[str, Any]) -> Any:
    from .const import DOMAIN  # noqa: PLC0415
    for e in hass.config_entries.async_entries(DOMAIN):
        rd = getattr(e, "runtime_data", None)
        if rd is not None and any(t.get("id") == tv.get("id") for t in (getattr(rd, "tvs", None) or [])):
            return getattr(rd, "markers", None)
    return None


def _reported_at(hass: HomeAssistant, tv: dict[str, Any]) -> float:
    """When the Plex player last reported its position (time.time()), 0 if never."""
    from datetime import datetime  # noqa: PLC0415
    st = tv.get(TV_PLEX) and hass.states.get(tv[TV_PLEX])
    at = st.attributes.get("media_position_updated_at") if st else None
    try:
        return (at if isinstance(at, datetime) else datetime.fromisoformat(str(at))).timestamp() if at else 0.0
    except (TypeError, ValueError):
        return 0.0


async def _where(hass: HomeAssistant, tv: dict[str, Any], since: float = 0.0) -> tuple[float | None, str]:
    """Where playback is: the server's session (viewOffset), else the Plex player's, but only a report made after
    `since` (time.time()): an older one may be from before the presses."""
    st = tv.get(TV_PLEX) and hass.states.get(tv[TV_PLEX])
    key = str((st.attributes.get("media_content_id") if st else "") or "")
    mk = _markers_of(hass, tv)
    if mk is not None and key.isdigit():
        got = await mk.server_position(tv, key)
        if got:
            return float(got["pos"]), "server"
    if since and _reported_at(hass, tv) < since:
        return None, "player (not reported since)"
    return position(hass, tv), "player"


def _clock(s: float | None) -> str:
    if s is None:
        return "?"
    s = max(0, int(round(s)))
    h, m = divmod(s // 60, 60)
    return f"{h}:{m:02d}:{s % 60:02d}" if h else f"{m}:{s % 60:02d}"


async def seek_checked(hass: HomeAssistant, tv: dict[str, Any], target: float, key=None, steps_log: list | None = None) -> float | None:
    """Seek to `target` s with Fast forward / Rewind presses, checked: plan from where playback really is (the
    server's session), send the presses in small groups 1 s apart, wait until the new position has settled, plan the
    rest from there; stop within a press of it, after SEEK_ROUNDS rounds, or after two rounds that didn't move it. A
    newer seek on the TV cancels this one. One Actions entry in Plex Center's log with every round. Returns where it
    landed."""
    from .eventlog import action  # noqa: PLC0415
    k = _tv_key(tv)
    gen = _SEEK_GEN[k] = _SEEK_GEN.get(k, 0) + 1
    fwd, back = float(tv.get(TV_SKIP_FWD) or 30), float(tv.get(TV_SKIP_BACK) or 10)
    group = max(1, int(tv.get("seek_group") or SEEK_GROUP))
    t0, rounds, still, how = time.time(), [], 0, ""
    async with _SEEK_LOCKS.setdefault(k, asyncio.Lock()):
        if _SEEK_GEN.get(k) != gen:
            return None   # a newer seek came while this one waited
        pos, src = await _where(hass, tv)
        if pos is None:
            raise HomeAssistantError(f"{_name(tv)}: can't seek, the Plex app isn't saying where it is")
        start, result = pos, None
        adb, rem = tv.get(TV_ADB), _remote_entity(hass, tv)
        adb_ok = _has(hass, adb) and hass.states.get(adb).state not in ("off", "unavailable")
        via = mapped(tv, "seek")
        use_rem = rem and (via == "remote" or (via != "adb" and not adb_ok))

        async def send(presses: list[str]) -> None:
            if use_rem:
                await _svc(hass, "remote", "send_command", {"command": [REMOTE_KEYS[x] for x in presses], "delay_secs": 0.3}, rem)
            elif adb_ok:
                codes = " ".join({"fast_forward": "KEYCODE_MEDIA_FAST_FORWARD", "rewind": "KEYCODE_MEDIA_REWIND"}[x] for x in presses)
                await _svc(hass, "androidtv", "adb_command", {"command": "input keyevent " + codes}, adb)
            elif key is not None:
                for i, x in enumerate(presses):
                    await key(x)
                    if i < len(presses) - 1:
                        await asyncio.sleep(0.12)
            else:
                raise HomeAssistantError(f"{_name(tv)}: no way to press Fast forward / Rewind (the Android TV Remote or ADB)")
        how = "the Android TV Remote" if use_rem else "ADB" if adb_ok else "PiPup keys"
        for r in range(SEEK_ROUNDS):
            a, b = seek_round(target - pos, fwd, back)
            if not a and not b:
                result = "landed"
                break
            presses = ["fast_forward"] * a + ["rewind"] * b
            playing = any(v[0] == "playing" for v in _snap(hass, tv).values())
            t_press = time.time()
            for i in range(0, len(presses), group):
                if _SEEK_GEN.get(k) != gen:
                    rounds.append(f"round {r + 1}: cancelled by a newer seek")
                    result = "cancelled"
                    break
                await send(presses[i:i + group])
                if i + group < len(presses):
                    await asyncio.sleep(SEEK_GAP_S)
            if result == "cancelled":
                break
            # the new position: moved from where it would be unmoved, and two reads that agree
            last, new, nsrc, settled = None, None, src, False
            for n in range(SEEK_POLLS):
                await asyncio.sleep(SEEK_SETTLE_S if n == 0 else 2)
                got, nsrc = await _where(hass, tv, t_press)
                if got is None:
                    continue
                new = got
                unmoved = pos + ((time.time() - t_press) if playing else 0.0)
                if abs(got - unmoved) < min(fwd, back) / 2:
                    last = None   # not moved (yet)
                    continue
                if last is not None and abs(got - last[0] - ((time.time() - last[1]) if playing else 0.0)) < 2.5:
                    settled = True
                    break
                last = (got, time.time())
            what = " + ".join(x for x in (f"{a} × Fast forward" if a else "", f"{b} × Rewind" if b else "") if x)
            ngroups = (len(presses) + group - 1) // group
            rounds.append(f"round {r + 1}: {what} ({ngroups} group{'s' if ngroups > 1 else ''}) → "
                          f"{_clock(new)}{'' if settled else ' (not settled)'} ({nsrc})")
            if new is None:
                result = "no position after the presses"
                break
            moved = abs(new - (pos + ((time.time() - t_press) if playing else 0.0))) >= min(fwd, back) / 2
            still = 0 if moved else still + 1
            pos = new
            if still >= 2:
                result = "gave up: two rounds didn't move it (are the keys reaching Plex?)"
                break
        else:
            a, b = seek_round(target - pos, fwd, back)
            result = "landed" if not a and not b else f"stopped after {SEEK_ROUNDS} rounds"
    err = pos - target
    detail = (f"to {_clock(target)} from {_clock(start)} ({src}) with {how}, groups of {group} · " + " · ".join(rounds)
              + f" · {result}: at {_clock(pos)} ({err:+.0f} s) in {time.time() - t0:.0f} s")
    if steps_log is not None:
        steps_log.append(detail)
    SEEK_RESULT[k] = {"checked": True, "target": round(target), "start": round(start), "landed": round(pos), "error_s": round(err),
                      "result": result, "rounds": rounds, "via": how, "group": group, "took_s": round(time.time() - t0, 1), "at": time.time()}
    action(hass, tv, "Seek", detail, ok=result in ("landed", "cancelled") or abs(err) <= max(fwd, back))
    return pos


VOLUME_ACTIONS = {"volume_up", "volume_down", "volume_set", "mute", "power_on", "power_off"}


async def _volume_power(hass: HomeAssistant, tv: dict[str, Any], route: str, action: str, value: float | None = None) -> None:
    """Volume through the player that controls the TV (PiPup, ADB or the Plex client); power through power_on / power_off."""
    if action == "power_on":
        await power_on(hass, tv)
        return
    if action == "power_off":
        await power_off(hass, tv)
        return
    pip, adb, own = tv.get(TV_PIPUP), tv.get(TV_ADB), tv.get(TV_VOLUME)
    if own:   # the TV's volume player (an AV processor): its volume, not the TV's
        if not hass.states.get(own):
            raise HomeAssistantError(f"{_name(tv)}: the volume player {own} isn't there")
        ent = own
    else:
        from .tvs import plex_volume_ok  # noqa: PLC0415
        ent = pip if pip and hass.states.get(pip) else adb if adb and hass.states.get(adb) \
            else tv.get(TV_PLEX) if plex_volume_ok(hass, tv.get(TV_PLEX)) else None
    if not ent:
        raise HomeAssistantError("No player to change the volume with")
    if action == "volume_set":   # 0–1 (the fill bar's drag)
        if ent == adb:
            raise HomeAssistantError(f"{_name(tv)}: setting the volume to a level needs PiPup or a Volume player")
        await _svc(hass, "media_player", "volume_set", {"volume_level": max(0.0, min(1.0, float(value or 0)))}, ent)
        return
    if ent == adb:
        key = {"volume_up": "VOLUME_UP", "volume_down": "VOLUME_DOWN", "mute": "VOLUME_MUTE"}[action]
        await _svc(hass, "androidtv", "adb_command", {"command": f"input keyevent KEYCODE_{key}"}, ent)
        return
    if action == "mute":
        st = hass.states.get(ent)
        await _svc(hass, "media_player", "volume_mute", {"is_volume_muted": not bool(st and st.attributes.get("is_volume_muted"))}, ent)
    else:
        await _svc(hass, "media_player", {"volume_up": "volume_up", "volume_down": "volume_down"}[action], {}, ent)




async def _room_first(hass: HomeAssistant, tv: dict[str, Any], title: str, activity: str | None, steps: "Steps") -> None:
    """The room on before something plays, as start() does: the TV's Easy AV Control room (the activity asked for, else
    its default) and its picture, else the TV's own Room power / Room status."""
    from . import avcontrol  # noqa: PLC0415
    av = avcontrol.applies(hass, tv)
    steps.note(f"Room: {_room_plan(hass, tv, av, True)}")
    if av and await avcontrol.ensure_on(hass, tv, av, title, activity):
        steps.mark(f"Easy AV Control {av.get('name') or av.get('room')} turned on")
        await _players_back(hass, tv)
        steps.mark("players back")
        steps.mark(await avcontrol.wait_picture(hass, av))
    if tv.get(TV_POWER) or tv.get(TV_STATUS):
        was = room_ready(hass, tv)
        await ensure_ready(hass, tv)
        steps.mark("room ready")
        if was is False:
            await _players_back(hass, tv)
            steps.mark("players back")


async def trailer(hass: HomeAssistant, tv: dict[str, Any], url: str | None = None, item: dict[str, Any] | None = None,
                  activity: str | None = None, title: str = "") -> None:
    """A trailer on the TV: a YouTube link opens in the TV's YouTube app; a Plex trailer (an extra) opens in Plex.
    Either way the room comes on first, the same way Play turns it on (Easy AV Control's activity, Room power)."""
    route = route_for(hass, tv)
    if route is None:
        raise HomeAssistantError(f"{tv.get(TV_NAME) or 'This TV'} has no usable player")
    if url:
        if not re.match(r"^https://(www\.)?(youtube\.com|youtu\.be)/[A-Za-z0-9_?=&./%+-]+$", url):
            raise HomeAssistantError("Only YouTube trailer links can be opened on the TV")
        steps = Steps(tv, f"{title or 'Trailer'} (trailer, YouTube)")
        try:
            await _room_first(hass, tv, title or "trailer", activity, steps)
            if tv.get(TV_PIPUP) and hass.states.get(tv[TV_PIPUP]):
                await _svc(hass, "pipup", "launch_app", {"uri": url}, tv[TV_PIPUP])
                steps.mark("YouTube opened (PiPup)")
            elif tv.get(TV_ADB):
                await _svc(hass, "androidtv", "adb_command", {"command": f"input keyevent KEYCODE_WAKEUP; am start -a android.intent.action.VIEW -d '{url}'"}, tv[TV_ADB])
                steps.mark("YouTube opened (ADB)")
            else:
                raise HomeAssistantError("Opening YouTube on this TV needs PiPup or ADB")
        except Exception as err:
            steps.log(hass, err)
            raise
        steps.log(hass)
        return
    if item:
        await start(hass, tv, item, "play", activity=activity)   # start() turns the room on and logs it
        return
    raise HomeAssistantError("Give a trailer link or a Plex title with a trailer")


# ---------------------------------------------------------------- did playback respond? (then retry over ADB)

RESPOND_S = 2.0      # how long a play / pause gets to show on the TV's players
MOVE_S = 6.0         # … and a skip / seek: the Plex player reports its position only every few seconds
_POLL_S = 0.25


def _adb_on(hass: HomeAssistant, tv: dict[str, Any]) -> bool:
    adb = tv.get(TV_ADB)
    return _has(hass, adb) and hass.states.get(adb).state not in ("off", "unavailable")


def _snap(hass: HomeAssistant, tv: dict[str, Any]) -> dict[str, tuple[str, float | None, str, float]]:
    """What the TV's players report now: {entity: (state, position, position updated at, when read)}."""
    out = {}
    for ent in (tv.get(TV_PLEX), tv.get(TV_PIPUP), tv.get(TV_ADB)):
        st = ent and hass.states.get(ent)
        if st and st.state in ("playing", "paused", "buffering"):
            pos = st.attributes.get("media_position")
            out[ent] = (st.state, float(pos) if pos is not None else None, str(st.attributes.get("media_position_updated_at")), time.time())
    return out


def _toggled(before: dict, now: dict, want: str | None) -> bool:
    """Play / pause took: a player went from playing to paused or back (to `want` when given)."""
    for ent, (s0, *_rest) in before.items():
        s1 = now.get(ent, (None,))[0]
        if s0 in ("playing", "paused") and s1 in ("playing", "paused") and s1 != s0 and (want is None or s1 == want):
            return True
    return False


def _moved(before: dict, now: dict, delta: float | None = None, target: float | None = None) -> bool:
    """A skip / seek took: a player reported a new position near where it should be, not where playback would be anyway."""
    for ent, (s0, p0, at0, t0) in before.items():
        s1, p1, at1, t1 = now.get(ent, (None, None, None, None))
        if p0 is None or p1 is None or at1 == at0:
            continue
        drift = (t1 - t0) if s0 == "playing" else 0.0
        anyway = p0 + drift
        if target is not None:
            if abs(p1 - target) < max(5.0, abs(anyway - target) * 0.5):
                return True
        elif delta and abs(p1 - anyway) >= max(3.0, abs(delta) * 0.5) and (p1 - anyway) * delta > 0:
            return True
    return False


async def _responded(hass: HomeAssistant, tv: dict[str, Any], before: dict, check, wait: float = RESPOND_S) -> bool:
    """Wait up to `wait` s for `check(before, now)`; also True when the players can't tell (no state to compare)."""
    if not before:
        return True
    for _ in range(int(wait / _POLL_S)):
        await asyncio.sleep(_POLL_S)
        if check(before, _snap(hass, tv)):
            return True
    return False


def _retrying(hass: HomeAssistant, tv: dict[str, Any], what: str, wait: float = RESPOND_S, how: str = "sent again over ADB") -> None:
    from .eventlog import record  # noqa: PLC0415
    record(hass, tv, what, HomeAssistantError(f"{what}: the TV didn't respond within {wait:g} s"), handled=how)


def _fresh(before: dict, now: dict) -> tuple[str, float, float] | None:
    """A player's position reported since `before` (state, position, when read), else None."""
    for ent, (s1, p1, at1, t1) in now.items():
        b = before.get(ent)
        if p1 is not None and (b is None or at1 != b[2]):
            return s1, p1, t1
    return None


# Keys for the Showtime Remote's navigation pad, Info and Subtitles: the Android TV Remote's names (ADB: KEYCODE_ + it)
KEY_ACTIONS = {"up": "DPAD_UP", "down": "DPAD_DOWN", "left": "DPAD_LEFT", "right": "DPAD_RIGHT", "select": "DPAD_CENTER",
               "back": "BACK", "info": "INFO", "captions": "CAPTIONS"}


async def send_key(hass: HomeAssistant, tv: dict[str, Any], action: str) -> None:
    """One key: the Android TV Remote (about 0.4 s), else ADB."""
    key = KEY_ACTIONS[action]
    rem = _remote_entity(hass, tv)
    if rem:
        await _svc(hass, "remote", "send_command", {"command": key}, rem)
    elif _adb_on(hass, tv):
        await _svc(hass, "androidtv", "adb_command", {"command": f"input keyevent KEYCODE_{key}"}, tv[TV_ADB])
    else:
        raise HomeAssistantError(f"{_name(tv)}: sending keys needs the Android TV Remote or ADB")


async def control(hass: HomeAssistant, tv: dict[str, Any], action: str, value: float | None = None) -> None:
    """play | pause | play_pause | stop (= Back) | home | seek (seconds) | skip (± seconds) | volume_up | volume_down | mute | power_on | power_off
    | up | down | left | right | select | back | info | captions (single keys)."""
    if action in KEY_ACTIONS:
        await send_key(hass, tv, action)
        return
    via = mapped(tv, ACTION_GROUP.get(action, ""))
    if via != "auto" and action not in ("power_on", "power_off"):   # the TV's command mapping names the integration
        await _forced(hass, tv, via, action, value)
        return
    route = route_for(hass, tv)
    if route is None and action not in VOLUME_ACTIONS:
        raise HomeAssistantError(f"{tv.get(TV_NAME) or 'This TV'} has no usable player")
    if action in VOLUME_ACTIONS:
        await _volume_power(hass, tv, route, action, value)
        return
    before = _snap(hass, tv)
    adb = tv.get(TV_ADB)
    retry = route != "adb" and _adb_on(hass, tv)   # the command went another way: ADB can press it if nothing happened

    async def adb_key(k: str) -> None:
        code = {"fast_forward": "MEDIA_FAST_FORWARD", "rewind": "MEDIA_REWIND"}.get(k, k.upper())
        await _svc(hass, "androidtv", "adb_command", {"command": f"input keyevent KEYCODE_{code}"}, adb)

    async def checked_toggle() -> None:
        """Play / pause didn't show on the TV within 2 s: press the media key over ADB."""
        was = next((v[0] for v in before.values() if v[0] in ("playing", "paused")), None)
        want = {"play": "playing", "pause": "paused"}.get(action) or {"playing": "paused", "paused": "playing"}.get(was)
        if not retry or was is None or (action != "play_pause" and was == want):   # can't tell, or nothing to change
            return
        if not await _responded(hass, tv, before, lambda b, n: _toggled(b, n, want)):
            _retrying(hass, tv, action.replace("_", " "))
            if route in ("pipup", "open"):
                learn_keys_first(hass, tv, action.replace("_", " "))
            # the key for the state wanted, never the toggle: a late first command plus this one still end there
            await adb_key("media_play" if want == "playing" else "media_pause")

    async def checked_move(delta: float | None, target: float | None) -> None:
        """A skip / seek didn't show within 2 s: Fast forward / Rewind presses over ADB instead (10 s and 30 s alike)."""
        known = [v for v in before.values() if v[1] is not None]
        if not retry or not known or not (delta or target is not None):
            return
        if await _responded(hass, tv, before, lambda b, n: _moved(b, n, delta, target), MOVE_S):
            return
        # Where is it really? Only a position reported since the command counts; without one, pressing could
        # overshoot a command that was just slow, so nothing is pressed.
        fresh = _fresh(before, _snap(hass, tv))
        what = f"skip {delta:+g} s" if delta is not None else f"seek to {target:g} s"
        if fresh is None and route in ("pipup", "open"):
            # PiPup's seek: a jump that lands shows on the Plex player within about a second, so no report at all
            # means nothing moved (the SHIELD: PiPup takes the seek and does nothing). Press it with the keys.
            learn_keys_first(hass, tv, "seek")
            state0, pos0, _at0, read0 = known[0]
            now0 = pos0 + ((time.time() - read0) if state0 == "playing" else 0.0)
            move = delta if delta is not None else target - now0
            _retrying(hass, tv, what, MOVE_S, "the Plex player showed no change: pressed with the media keys")
            if target is not None:
                await seek_checked(hass, tv, target, adb_key)
            elif move:
                await _skip_keys(hass, tv, adb_key, move, now0)
            return
        if fresh is None:
            _retrying(hass, tv, what, MOVE_S, "not sent again: the TV didn't report where it is")
            return
        state0, pos0, _at0, read0 = known[0]
        aim = target if target is not None else pos0 + ((time.time() - read0) if state0 == "playing" else 0.0) + delta
        s1, p1, t1 = fresh
        now = p1 + ((time.time() - t1) if s1 == "playing" else 0.0)
        missing = aim - now
        if abs(missing) < 3:
            return
        _retrying(hass, tv, what, MOVE_S, f"pressed over ADB for the {missing:+.0f} s still missing")
        await _skip_keys(hass, tv, adb_key, missing, now)

    # The Android TV Remote first (command-mapping reference): about 0.4 s and it took every press on both TVs.
    # A play / pause it didn't show within 2 s goes again over ADB with the key for the state wanted.
    rem0 = _remote_entity(hass, tv)
    plays = any(v[0] in ("playing", "paused", "buffering") for v in before.values())
    if rem0 and (action == "home" or (plays and action in ("play", "pause", "play_pause", "stop", "skip"))):
        async def rkey(k: str) -> None:
            await _svc(hass, "remote", "send_command", {"command": REMOTE_KEYS.get(k, k.upper())}, rem0)
        if action in ("play", "pause", "play_pause"):
            was = next((v[0] for v in before.values() if v[0] in ("playing", "paused")), None)
            want = {"play": "playing", "pause": "paused"}.get(action) or {"playing": "paused", "paused": "playing"}.get(was)
            k = "media_play" if want == "playing" else "media_pause" if want == "paused" else "media_play_pause"
            await rkey(k)
            if want and was != want and _adb_on(hass, tv) \
                    and not await _responded(hass, tv, before, lambda b, n: _toggled(b, n, want)):
                _retrying(hass, tv, action.replace("_", " "))
                await adb_key(k)
        elif action in ("stop", "home"):
            await rkey("back" if action == "stop" else "home")   # the Plex app ignores Stop; Back leaves the player
        else:
            await _skip_keys(hass, tv, rkey, float(value or 0), position(hass, tv))
        return

    if route == "plex":
        ent = tv[TV_PLEX]
        mp = {"play": "media_play", "pause": "media_pause", "play_pause": "media_play_pause", "stop": "media_stop"}
        if action in mp:
            await _svc(hass, "media_player", mp[action], {}, ent)
            if action != "stop":
                await checked_toggle()
        elif action == "seek":
            await _svc(hass, "media_player", "media_seek", {"seek_position": max(0.0, float(value or 0))}, ent)
            await checked_move(None, max(0.0, float(value or 0)))
        elif action == "skip":
            st = hass.states.get(ent)
            pos = float((st and st.attributes.get("media_position")) or 0)
            await _svc(hass, "media_player", "media_seek", {"seek_position": max(0.0, pos + float(value or 0))}, ent)
            await checked_move(float(value or 0), None)
        return
    pip = route in ("pipup", "open")
    ent = tv[TV_PIPUP] if pip else tv[TV_ADB]
    rem = _remote_entity(hass, tv)

    async def fast_key(k: str) -> None:
        """A key the quickest way the TV has: the Android TV Remote (about 0.1 s), else ADB, else PiPup."""
        if rem:
            await _svc(hass, "remote", "send_command", {"command": REMOTE_KEYS.get(k, k.upper())}, rem)
        elif _adb_on(hass, tv):
            await adb_key(k)
        else:
            await key(k)

    # The app on screen doesn't share its playback (PiPup's player doesn't report it): PiPup's play / pause / seek
    # do nothing there, so send the media keys at once instead of waiting for them to fail.
    keys_only = pip and (keys_first(hass, tv) or not media_session(hass, tv)) and bool(rem or _adb_on(hass, tv)) \
        and any(v[0] in ("playing", "paused", "buffering") for v in before.values())   # something plays (the Plex player says)

    async def key(k: str) -> None:
        if not pip:
            await adb_key(k)
            return
        try:
            await _svc(hass, "pipup", "send_key", {"key": k}, ent)
        except HomeAssistantError as err:
            # Back / Home need PiPup's accessibility service (off on the SHIELD): ADB presses them instead
            if not _has(hass, adb):
                raise
            from .eventlog import record  # noqa: PLC0415
            record(hass, tv, f"{k} key (PiPup)", err, handled="pressed with ADB instead")
            await adb_key(k)

    if action in ("play", "pause", "play_pause") and keys_only:
        was = next((v[0] for v in before.values() if v[0] in ("playing", "paused")), None)
        want = {"play": "playing", "pause": "paused"}.get(action) or {"playing": "paused", "paused": "playing"}.get(was)
        await fast_key("media_play" if want == "playing" else "media_pause" if want == "paused" else "media_play_pause")
    elif action in ("play", "pause", "play_pause"):
        await _svc(hass, "media_player", {"play": "media_play", "pause": "media_pause", "play_pause": "media_play_pause"}[action], {}, ent)
        await checked_toggle()
    elif action == "stop":
        await (fast_key if keys_only else key)("back")   # the Plex app ignores Stop; Back leaves the player for the title's page
    elif action == "home":
        await key("home")
    elif action == "seek":
        target = max(0.0, float(value or 0))
        if pip and not keys_only:
            try:
                await _svc(hass, "media_player", "media_seek", {"seek_position": target}, ent)
                await checked_move(None, target)
                return
            except HomeAssistantError as err:
                if not _no_session(err):
                    raise
                from .eventlog import record  # noqa: PLC0415
                learn_keys_first(hass, tv, "seek")
                record(hass, tv, "seek (PiPup)", err, handled="seeked with Fast forward / Rewind presses")
        await seek_checked(hass, tv, target, fast_key if keys_only else key)
    elif action == "skip":
        if pip and not keys_only:
            try:
                await _svc(hass, "pipup", "seek", {"offset": float(value or 0)}, ent)
                await checked_move(float(value or 0), None)
                return
            except HomeAssistantError as err:
                if not _no_session(err):
                    raise
                from .eventlog import record  # noqa: PLC0415
                learn_keys_first(hass, tv, "skip")
                record(hass, tv, "skip (PiPup)", err, handled="skipped with Fast forward / Rewind presses")
        await _skip_keys(hass, tv, fast_key if keys_only else key, float(value or 0), position(hass, tv))
    else:
        raise HomeAssistantError(f"Unknown action {action}")
