"""Plex markers of what plays on each TV: intros, credits, final credits and commercials.

* The card shows Skip intro / Skip credits from them, and Up next once the credits start.
* Every marker's start and end fires a ``plex_center_marker`` event (tv, type, phase, title, view_offset, seconds
  past the marker), is written to Plex Center's log (Info, always kept) and, when the TV's setting says so, shown in
  a popup on the card. The older ``plex_center_credits_started`` event still fires when the final credits start.
* Per TV (Automations): at the credits Pause, or Play the next episode after N seconds; the "At the credits" scene
  or script; Skip intro. Each with an offset (seconds before or after the marker). Not while Demos plays on the TV.

Markers are read once per item (``includeMarkers``) and cached. The position is worked out from the Plex player's
``media_position`` and when it was reported, checked once a second. That report can be minutes old (the SHIELD), so
within ``NEAR_S`` of a marker the position is read from the server's session (``viewOffset``) every ``SERVER_EVERY_S``.
A point fires when the position crosses it in normal play; a title resumed or seeked past a point doesn't fire it.
"""

from __future__ import annotations

import asyncio
from collections import OrderedDict
from datetime import timedelta
import logging
import time
from typing import Any

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval

from .const import DOMAIN, TV_CREDITS, TV_ID, TV_NAME, TV_PLEX, TV_USER

_LOGGER = logging.getLogger(__name__)
EVENT_CREDITS = f"{DOMAIN}_credits_started"
EVENT_MARKER = f"{DOMAIN}_marker"
SIGNAL_MARKER = f"{DOMAIN}_marker_seen"      # dispatcher: the card's popup subscription
CACHE_SIZE = 256
TICK = timedelta(seconds=1)
CREDIT_DOMAINS = ("scene", "script")
NEAR_S = 20.0          # this close to a point: ask the server for the position
SERVER_EVERY_S = 2.0   # … at most this often
SERVER_FRESH_S = 4.0   # a server position this old is still used (plus the time since)
JUMP_S = 15.0          # a move further than this between two checks is a seek: points in between don't fire

# TV settings (Automations)
TV_AT_CREDITS = "at_credits"         # "" (nothing) | pause | next
TV_CREDITS_OFFSET = "credits_offset"  # seconds after (+) or before (-) the credits start, for the action and Run
TV_NEXT_S = "next_after_s"           # Play next: after this many seconds
TV_SKIP_INTRO = "skip_intro"         # True: skip the intro (once per episode)
TV_INTRO_OFFSET = "intro_offset"     # seconds after (+) or before (-) the intro starts
TV_MARKER_POPUP = "marker_popup"     # "" (off) | all | tv | admin: who sees the marker popup on the card
POPUPS = ("all", "tv", "admin")
AT_CREDITS = ("pause", "next")
NEXT_DEFAULT_S = 10
TYPE_NAMES = {"intro": "Intro", "credits": "Credits", "final_credits": "Final credits", "commercial": "Commercial"}


def _secs(ms: Any) -> int | None:
    try:
        return int(int(ms) / 1000)
    except (TypeError, ValueError):
        return None


def parse_markers(item: Any) -> dict[str, Any]:
    """{intro, credits: [start, end] | None, list: [{type, start, end}]} in seconds, from a plexapi item with markers.

    ``credits`` (Skip credits, Up next, the credits actions): the final credits (Plex marks them ``final``), else
    the last credits marker. ``list``: every marker: intro, credits, final_credits, commercial.
    """
    intro = credits = final = None
    out: list[dict[str, Any]] = []
    for m in getattr(item, "markers", None) or []:
        kind = getattr(m, "type", None)
        span = [_secs(getattr(m, "start", None)), _secs(getattr(m, "end", None))]
        if None in span or span[1] <= span[0]:
            continue
        if kind == "intro":
            intro = intro or span
            out.append({"type": "intro", "start": span[0], "end": span[1]})
        elif kind == "credits":
            credits = span if credits is None or span[0] > credits[0] else credits
            is_final = bool(getattr(m, "final", False))
            if is_final:
                final = span
            out.append({"type": "final_credits" if is_final else "credits", "start": span[0], "end": span[1]})
        elif kind == "commercial":
            out.append({"type": "commercial", "start": span[0], "end": span[1]})
    out.sort(key=lambda x: x["start"])
    return {"intro": intro, "credits": final or credits, "list": out}


def _playing_key(st) -> str | None:
    if st is None or st.state != "playing":
        return None
    key = str(st.attributes.get("media_content_id") or "")
    return key if key.isdigit() else None


def _num(tv: dict[str, Any], key: str, default: float = 0.0) -> float:
    try:
        return float(tv.get(key) if tv.get(key) is not None else default)
    except (TypeError, ValueError):
        return default


def _clock(s: float) -> str:
    s = max(0, int(round(s)))
    h, m = divmod(s // 60, 60)
    return f"{h}:{m:02d}:{s % 60:02d}" if h else f"{m}:{s % 60:02d}"


def points(tv: dict[str, Any], mk: dict[str, Any]) -> list[dict[str, Any]]:
    """When something happens in a title on this TV: each marker's start and end (the event), and the TV's hooks
    (its offsets added). Sorted by time."""
    out: list[dict[str, Any]] = []
    for i, m in enumerate(mk.get("list") or []):
        for phase in ("started", "ended"):
            out.append({"id": f"m{i}{phase[0]}", "at": float(m["start"] if phase == "started" else m["end"]),
                        "kind": "event", "marker": m, "phase": phase})
    cr = mk.get("credits")
    if cr and (tv.get(TV_AT_CREDITS) in AT_CREDITS or tv.get(TV_CREDITS)):
        off = _num(tv, TV_CREDITS_OFFSET)
        out.append({"id": "hc", "at": max(0.0, cr[0] + off), "kind": "credits", "marker": {"type": "credits", "start": cr[0], "end": cr[1]},
                    "offset": off})
    intro = mk.get("intro")
    if intro and tv.get(TV_SKIP_INTRO):
        off = _num(tv, TV_INTRO_OFFSET)
        if intro[0] + off < intro[1] - 1:
            out.append({"id": "hi", "at": max(0.0, intro[0] + off), "kind": "intro", "marker": {"type": "intro", "start": intro[0], "end": intro[1]},
                        "offset": off})
    out.sort(key=lambda p: p["at"])
    return out


class Markers:
    """The markers of one Plex Center entry's TVs: the events, the hooks, the popup."""

    def __init__(self, hass: HomeAssistant, conn: Any) -> None:
        self.hass = hass
        self.conn = conn
        self.entry: Any = None   # set by __init__ (Play next, Demos)
        self.cache: OrderedDict[str, dict[str, Any]] = OrderedDict()
        self._pending: set[str] = set()
        self._tvs: list[dict[str, Any]] = []
        self._last: dict[str, tuple[str, float, str]] = {}   # tv id: (key, position at the last check, from where)
        self._fired: dict[str, tuple[str, set[str]]] = {}   # tv id: (key, point ids fired for it)
        self._srv: dict[str, dict[str, Any]] = {}       # tv id: the server's {key, pos, state, at}
        self._asking: set[str] = set()
        self._asked: dict[str, float] = {}
        self._next_task: dict[str, asyncio.Task] = {}
        self._unsubs: list[Any] = []

    @callback
    def track(self, tvs: list[dict[str, Any]]) -> None:
        """Watch the TVs' Plex players (again, after the TV list changed)."""
        self.stop()
        self._tvs = [tv for tv in tvs if tv.get(TV_PLEX)]
        ents = [tv[TV_PLEX] for tv in self._tvs]
        if not ents:
            return
        self._unsubs.append(async_track_state_change_event(self.hass, ents, self._changed))
        self._unsubs.append(async_track_time_interval(self.hass, self._tick, TICK))
        for tv in self._tvs:
            self._want(tv)

    @callback
    def stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs = []
        for t in self._next_task.values():
            t.cancel()
        self._next_task = {}

    def get(self, key: str | None) -> dict[str, Any] | None:
        return self.cache.get(str(key)) if key else None

    async def async_get(self, tv: dict[str, Any], key: str) -> dict[str, Any]:
        """The item's markers (fetched once, then cached)."""
        key = str(key)
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key]

        def fetch(server):
            item = server.fetchItem(int(key))
            item.reload(includeMarkers=True)
            return parse_markers(item)

        try:
            found = await self.conn.async_call(tv.get(TV_USER), fetch)
        except Exception as err:  # noqa: BLE001 - no markers: no Skip buttons, no event
            _LOGGER.debug("Plex Center: no markers for %s: %s", key, err)
            found = {"intro": None, "credits": None, "list": []}
        self.cache[key] = found
        while len(self.cache) > CACHE_SIZE:
            self.cache.popitem(last=False)
        return found

    @callback
    def _changed(self, event: Event) -> None:
        ent = event.data.get("entity_id")
        for tv in self._tvs:
            if tv[TV_PLEX] == ent:
                self._want(tv)

    @callback
    def _want(self, tv: dict[str, Any]) -> None:
        key = _playing_key(self.hass.states.get(tv[TV_PLEX]))
        if key and key not in self.cache and key not in self._pending:
            self._pending.add(key)

            async def load() -> None:
                try:
                    await self.async_get(tv, key)
                finally:
                    self._pending.discard(key)
            self.hass.async_create_task(load())

    # ------------------------------------------------------------------ the position

    def position(self, tv: dict[str, Any], st, key: str) -> tuple[float | None, str]:
        """(position now, where it came from): the server's, while fresh, else the Plex player's estimate."""
        from .resume import _position  # noqa: PLC0415
        s = self._srv.get(tv[TV_ID])
        if s and s["key"] == key and time.monotonic() - s["at"] < SERVER_FRESH_S:
            return s["pos"] + (time.monotonic() - s["at"] if s["state"] == "playing" else 0.0), "server position"
        return _position(st), "the Plex player's estimate"

    async def server_position(self, tv: dict[str, Any], key: str) -> dict[str, Any] | None:
        """Read the TV's session from the server: {key, pos, state, at}, or None (no such session)."""
        user = tv.get(TV_USER) or ""

        def fetch(server):
            for s in server.sessions():
                names = getattr(s, "usernames", None) or []
                if str(getattr(s, "ratingKey", "")) == key and (not user or user in names):
                    player = (getattr(s, "players", None) or [None])[0]
                    return {"pos": (getattr(s, "viewOffset", 0) or 0) / 1000, "state": getattr(player, "state", None) or "playing"}
            return None
        try:
            got = await self.conn.async_call("", fetch)
        except Exception as err:  # noqa: BLE001 - the estimate is used instead
            _LOGGER.debug("Plex Center: no session position for %s: %s", tv.get(TV_NAME), err)
            return None
        if not isinstance(got, dict) or "pos" not in got:
            return None
        if got:
            got = {**got, "key": key, "at": time.monotonic()}
            self._srv[tv[TV_ID]] = got
        return got

    @callback
    def _ask(self, tv: dict[str, Any], key: str) -> None:
        tid = tv[TV_ID]
        if tid in self._asking or time.monotonic() - self._asked.get(tid, 0) < SERVER_EVERY_S:
            return
        self._asking.add(tid)
        self._asked[tid] = time.monotonic()

        async def run() -> None:
            try:
                await self.server_position(tv, key)
            finally:
                self._asking.discard(tid)
        self.hass.async_create_task(run())

    # ------------------------------------------------------------------ crossing the points

    @callback
    def _tick(self, _now=None) -> None:
        for tv in self._tvs:
            st = self.hass.states.get(tv[TV_PLEX])
            key = _playing_key(st)
            mk = self.cache.get(key or "")
            if not key or not mk or not (mk.get("list") or mk.get("credits") or mk.get("intro")):
                continue
            if "list" not in mk:   # cached by an older version
                mk = {**mk, "list": [{"type": t, "start": v[0], "end": v[1]} for t, v in (("intro", mk.get("intro")), ("credits", mk.get("credits"))) if v]}
            pos, src = self.position(tv, st, key)
            if pos is None:
                continue
            pts = points(tv, mk)
            fired_key, fired = self._fired.get(tv[TV_ID], (None, set()))
            if fired_key != key:
                fired = set()
                self._fired[tv[TV_ID]] = (key, fired)
            if any(p["id"] not in fired and 0 <= p["at"] - pos <= NEAR_S for p in pts):
                self._ask(tv, key)
            prev = self._last.get(tv[TV_ID])
            self._last[tv[TV_ID]] = (key, pos, src)
            if prev is None or prev[0] != key:
                continue
            # the server corrected a stale estimate: what it crossed is late, not seeked past
            corrected = len(prev) > 2 and prev[2] != src and src.startswith("server")
            for p in pts:
                if p["id"] in fired or not prev[1] < p["at"] <= pos:
                    continue
                fired.add(p["id"])
                if pos - prev[1] > JUMP_S and not corrected:   # a seek (or a resume) went past it
                    if p["kind"] != "event":
                        self._note(tv, st, p, pos, src, "skipped: the position jumped past it (a seek)")
                    continue
                if corrected and pos > p["marker"]["end"]:   # found out too late: that part is over
                    if p["kind"] != "event":
                        self._note(tv, st, p, pos, src, "skipped: already past the end of the marker when the server's position came in")
                    continue
                self.hass.async_create_task(self._fire(tv, st, key, mk, p, pos, src))

    def _demos_running(self, tv: dict[str, Any]) -> bool:
        d = getattr(getattr(self.entry, "runtime_data", None), "demos", None)
        try:
            return bool(d) and d.status(tv[TV_ID]).get("state") in ("starting", "playing", "paused")
        except Exception:  # noqa: BLE001 - no Demos: not running
            return False

    async def _fire(self, tv: dict[str, Any], st, key: str, mk: dict[str, Any], p: dict[str, Any], pos: float, src: str) -> None:
        if p["kind"] == "event":
            self._event(tv, st, key, p, pos, src)
            return
        if self._demos_running(tv):
            self._note(tv, st, p, pos, src, "held back: Demos is playing on this TV")
            return
        if p["kind"] == "intro":
            self._note(tv, st, p, pos, src, await self.skip_intro(tv, key, float(p["marker"]["end"])))
            return
        done = []
        ent = tv.get(TV_CREDITS)
        if ent and ent.split(".", 1)[0] in CREDIT_DOMAINS:
            try:
                await self.hass.services.async_call(ent.split(".", 1)[0], "turn_on", {"entity_id": ent}, blocking=False)
                done.append(f"ran {ent}")
            except Exception as err:  # noqa: BLE001 - say so, carry on
                done.append(f"{ent} failed: {err}")
        what = tv.get(TV_AT_CREDITS)
        if what == "pause":
            done.append(await self.pause_if_playing(tv, key))
        elif what == "next":
            wait = max(1.0, _num(tv, TV_NEXT_S, NEXT_DEFAULT_S))
            done.append(f"the next episode in {wait:g} s")
            old = self._next_task.pop(tv[TV_ID], None)
            if old:
                old.cancel()
            self._next_task[tv[TV_ID]] = self.hass.async_create_task(self._play_next(tv, key, wait))
        self._note(tv, st, p, pos, src, "; ".join(done) or "nothing to do")

    async def skip_intro(self, tv: dict[str, Any], key: str, end: float) -> str:
        """Jump to the intro's end. A seek through the Plex player does nothing on these TVs and PiPup's needs a
        session, so it's a skip by the distance from the server's position: Fast forward presses through the TV's
        Jump / Seek mapping (the Android TV Remote or ADB). Then the server says where it landed."""
        from .play import control, mapped  # noqa: PLC0415
        srv = await self.server_position(tv, key)
        st = self.hass.states.get(tv[TV_PLEX])
        now, src = (srv["pos"], "server") if srv else (self.position(tv, st, key)[0], "estimate")
        if now is None:
            return "Skip intro: no position to skip from"
        move = end - now
        if move < 5:
            return f"Skip intro: already at {_clock(now)}, nothing to skip"
        via = mapped(tv, "seek" if move > 60 else "jump")
        try:
            await control(self.hass, tv, "skip", move)
        except Exception as err:  # noqa: BLE001 - say so
            return f"Skip intro failed: {err}"
        await asyncio.sleep(4)
        got = await self.server_position(tv, key)
        landed = f"landed at {_clock(got['pos'])} ({got['pos'] - end:+.0f} s from the intro's end)" if got else "where it landed: no server report"
        return f"skipped {move:+.0f} s from {_clock(now)} ({src}) with Fast forward presses ({via}); {landed}"

    async def pause_if_playing(self, tv: dict[str, Any], key: str) -> str:
        """Pause only when it plays: every Pause / Play key toggles in Plex (any route), so a Pause sent to a paused
        player would start it. The Plex player and the server are both asked, and the player again just before."""
        from .play import control  # noqa: PLC0415
        st = self.hass.states.get(tv[TV_PLEX])
        if not st or st.state != "playing":
            return f"not paused: the Plex player says {st.state if st else 'nothing'}"
        srv = await self.server_position(tv, key)
        if srv and srv.get("state") not in (None, "playing"):
            return f"not paused: the server says {srv['state']}"
        st = self.hass.states.get(tv[TV_PLEX])
        if not st or st.state != "playing":
            return f"not paused: the Plex player says {st.state if st else 'nothing'} (checked again)"
        try:
            await control(self.hass, tv, "pause")
        except Exception as err:  # noqa: BLE001 - say so
            return f"Pause failed: {err}"
        return "paused"

    async def _play_next(self, tv: dict[str, Any], key: str, wait: float) -> None:
        """At the credits: after `wait` s, the next episode, unless it was paused, stopped or moved on (Plex's own
        autoplay) meanwhile. Logged either way."""
        from .eventlog import marker  # noqa: PLC0415
        name = tv.get(TV_NAME) or tv.get(TV_ID)
        try:
            t0 = time.monotonic()
            while time.monotonic() - t0 < wait:
                await asyncio.sleep(1)
                st = self.hass.states.get(tv[TV_PLEX])
                now_key = str((st.attributes.get("media_content_id") if st else "") or "")
                if now_key and now_key != key:
                    marker(self.hass, tv, "Play next", f"not played: {name} already moved on to another title (Plex's own autoplay?)")
                    return
                if not st or st.state != "playing":
                    marker(self.hass, tv, "Play next", f"cancelled: the player went {st.state if st else 'away'} during the wait")
                    return
            entry = self.entry

            def find(server):
                ep = server.fetchItem(int(key))
                if getattr(ep, "type", None) != "episode":
                    return None
                eps = sorted(ep.show().episodes(), key=lambda e: (e.parentIndex or 0, e.index or 0))
                cur = (ep.parentIndex or 0, ep.index or 0)
                return next((str(e.ratingKey) for e in eps if (e.parentIndex or 0, e.index or 0) > cur), None)
            nxt = await self.conn.async_call(tv.get(TV_USER), find)
            if not nxt:
                marker(self.hass, tv, "Play next", "not played: no next episode")
                return
            from .play import start  # noqa: PLC0415
            from .services import _resolve  # noqa: PLC0415
            item = await _resolve(self.hass, entry, tv, nxt, None, "play")
            await start(self.hass, tv, item, "play", start_room=False)
            marker(self.hass, tv, "Play next", f"played {item.get('show') or ''} S{item.get('season')}E{item.get('episode')} after {wait:g} s".replace("  ", " "))
        except asyncio.CancelledError:
            raise
        except Exception as err:  # noqa: BLE001 - say so
            marker(self.hass, tv, "Play next", f"failed: {err}", ok=False)
        finally:
            if self._next_task.get(tv[TV_ID]) is asyncio.current_task():
                self._next_task.pop(tv[TV_ID], None)

    # ------------------------------------------------------------------ telling about it

    def _event(self, tv: dict[str, Any], st, key: str, p: dict[str, Any], pos: float, src: str) -> None:
        a = st.attributes if st else {}
        m = p["marker"]
        past = round(pos - p["at"], 1)
        data = {"tv": tv[TV_ID], "tv_name": tv.get(TV_NAME), "type": m["type"], "phase": p["phase"], "key": key,
                "title": a.get("media_title"), "show": a.get("media_series_title"), "view_offset": round(pos, 1),
                "seconds_past": past, "marker_start": m["start"], "marker_end": m["end"], "source": "server" if src.startswith("server") else "estimate"}
        self.hass.bus.async_fire(EVENT_MARKER, data)
        cr = self.cache.get(key, {}).get("credits")
        if p["phase"] == "started" and m["type"] in ("credits", "final_credits") and cr and m["start"] == cr[0]:
            self.hass.bus.async_fire(EVENT_CREDITS, {
                "tv": tv[TV_ID], "tv_name": tv.get(TV_NAME), "key": key, "title": a.get("media_title"),
                "show": a.get("media_series_title"), "user": tv.get(TV_USER) or "", "credits_start": cr[0], "credits_end": cr[1]})
        text = (f"{TYPE_NAMES.get(m['type'], m['type'])} {p['phase']} · {self._what(a)} at {_clock(pos)} · "
                f"{abs(past):.1f} s {'past' if past >= 0 else 'before'} the marker ({src})")
        self._tell(tv, TYPE_NAMES.get(m["type"], m["type"]), text, data)

    def _note(self, tv: dict[str, Any], st, p: dict[str, Any], pos: float, src: str, result: str, ok: bool = True) -> None:
        a = st.attributes if st else {}
        off = p.get("offset") or 0
        hook = "At the credits" if p["kind"] == "credits" else "At the intro"
        when = f"{off:+g} s from the marker" if off else "at the marker"
        past = round(pos - p["at"], 1)
        text = f"{hook} ({when}) · {self._what(a)} at {_clock(pos)} · {abs(past):.1f} s {'past' if past >= 0 else 'before'} it ({src}) · {result}"
        self._tell(tv, hook, text, {"tv": tv[TV_ID], "hook": p["kind"], "result": result}, ok=ok)

    @staticmethod
    def _what(a: dict[str, Any]) -> str:
        show, title = a.get("media_series_title"), a.get("media_title")
        s, e = a.get("media_season"), a.get("media_episode")
        if show and s is not None and e is not None:
            return f"{show} S{s}E{e}"
        return str(title or show or "the title")

    def _tell(self, tv: dict[str, Any], what: str, text: str, data: dict[str, Any], ok: bool = True) -> None:
        """Plex Center's log (Info, always kept) and, per the TV's setting, the card's popup."""
        from .eventlog import marker  # noqa: PLC0415
        marker(self.hass, tv, f"Marker: {what}", text, ok=ok)
        mode = tv.get(TV_MARKER_POPUP)
        if mode in POPUPS:
            async_dispatcher_send(self.hass, SIGNAL_MARKER, {"tv": tv[TV_ID], "tv_name": tv.get(TV_NAME), "popup": mode,
                                                             "title": f"{tv.get(TV_NAME) or ''} · {what}", "text": text, **data})
