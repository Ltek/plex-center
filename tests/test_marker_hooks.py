"""Marker events and the per-TV hooks: every start / end fires plex_center_marker; At the credits (Pause, Play next,
Run) and Skip intro with their offsets; Pause only when it plays; nothing while Demos plays; the popup and the log."""

import asyncio
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.plex_center import eventlog, markers as mkmod
from custom_components.plex_center.markers import EVENT_MARKER, SIGNAL_MARKER, Markers, points

MK = {"intro": [30, 90], "credits": [3400, 3600], "list": [
    {"type": "intro", "start": 30, "end": 90}, {"type": "commercial", "start": 1000, "end": 1060},
    {"type": "final_credits", "start": 3400, "end": 3600}]}
TV = {"id": "th", "name": "Theater", "plex_client": "media_player.plex_th", "plex_user": "Theater"}


def _player(hass: HomeAssistant, pos: float, state: str = "playing", key: str = "42") -> None:
    hass.states.async_set("media_player.plex_th", state, {"media_content_id": key, "media_title": "Fog Bank",
                                                         "media_series_title": "Harbor Lights", "media_season": 2, "media_episode": 5,
                                                         "media_position": pos, "media_duration": 3600,
                                                         "media_position_updated_at": dt_util.utcnow().isoformat()})


def _mk(hass, tv, session=None):
    conn = MagicMock()

    async def call(user, fn):
        server = MagicMock()
        server.sessions.return_value = session() if session else []
        return fn(server)
    conn.async_call = call
    m = Markers(hass, conn)
    m.cache["42"] = MK
    m._tvs = [tv]
    return m


async def _play(hass, m, positions):
    for p in positions:
        _player(hass, p)
        m._tick()
        await hass.async_block_till_done()


def test_points_and_offsets() -> None:
    pts = points({**TV, "at_credits": "pause", "credits_offset": -5, "skip_intro": True, "intro_offset": 3}, MK)
    ids = {p["id"]: p["at"] for p in pts}
    assert ids["hc"] == 3395 and ids["hi"] == 33, ids
    assert [p["at"] for p in pts if p["kind"] == "event"] == [30, 90, 1000, 1060, 3400, 3600]
    assert not any(p["kind"] != "event" for p in points(TV, MK)), "no hooks unless set"


async def test_every_marker_fires_an_event_and_an_info_entry(hass: HomeAssistant) -> None:
    got: list[Any] = []
    hass.bus.async_listen(EVENT_MARKER, lambda e: got.append(e.data))
    m = _mk(hass, TV)
    await _play(hass, m, [29, 31, 89, 91, 999, 1001, 1059, 1061])
    assert [(e["type"], e["phase"]) for e in got] == [("intro", "started"), ("intro", "ended"), ("commercial", "started"), ("commercial", "ended")]
    e = got[0]
    assert e["tv"] == "th" and e["title"] == "Fog Bank" and 0 <= e["seconds_past"] <= 2 and e["view_offset"] >= 30 and e["source"] == "estimate"
    log = [x for x in eventlog.entries(hass) if x["action"].startswith("Marker")]
    assert len(log) == 4 and log[0]["level"] == "marker" and "Intro started · Harbor Lights S2E5 at 0:3" in log[0]["message"], log[0]
    eventlog.set_level(hass, "error")
    assert len([x for x in eventlog.entries(hass) if x["action"].startswith("Marker")]) == 4, "kept at every level"


async def test_a_seek_past_a_marker_does_not_fire(hass: HomeAssistant) -> None:
    got: list[Any] = []
    hass.bus.async_listen(EVENT_MARKER, lambda e: got.append(e.data))
    m = _mk(hass, {**TV, "skip_intro": True})
    with patch("custom_components.plex_center.play.control", AsyncMock()) as ctl:
        await _play(hass, m, [10, 200])
    assert got == [] and not ctl.called
    assert any("jumped past it" in x["message"] for x in eventlog.entries(hass)), "the hook says it was skipped"


async def test_pause_at_the_credits_with_an_offset_only_when_playing(hass: HomeAssistant) -> None:
    tv = {**TV, "at_credits": "pause", "credits_offset": 5, "credits_entity": "scene.lights_up"}
    scene = []
    hass.services.async_register("scene", "turn_on", lambda call: scene.append(call.data["entity_id"]))
    m = _mk(hass, tv)
    with patch("custom_components.plex_center.play.control", AsyncMock()) as ctl:
        await _play(hass, m, [3399, 3401, 3403])
        assert not ctl.called and not scene, "the offset: not yet"
        await _play(hass, m, [3405])
        await asyncio.sleep(0); await hass.async_block_till_done()
        assert ctl.await_args.args[2] == "pause" and scene == ["scene.lights_up"]
        entry = [x for x in eventlog.entries(hass) if x["action"] == "Marker: At the credits"][-1]
        assert "(+5 s from the marker)" in entry["message"] and "paused" in entry["message"], entry
    _player(hass, 3500, state="paused")
    assert (await m.pause_if_playing(tv, "42")).startswith("not paused: the Plex player says paused")
    _player(hass, 3500)
    m2 = _mk(hass, tv, session=lambda: [SimpleNamespace(ratingKey=42, usernames=["Theater"], viewOffset=3500000, players=[SimpleNamespace(state="paused")])])
    with patch("custom_components.plex_center.play.control", AsyncMock()) as ctl:
        assert (await m2.pause_if_playing(tv, "42")) == "not paused: the server says paused" and not ctl.called


async def test_server_position_near_a_marker(hass: HomeAssistant) -> None:
    """The player's estimate is stale (says 3390): the server says 3402, so the credits fire."""
    got: list[Any] = []
    hass.bus.async_listen(EVENT_MARKER, lambda e: got.append(e.data))
    m = _mk(hass, TV, session=lambda: [SimpleNamespace(ratingKey=42, usernames=["Theater"], viewOffset=3402000, players=[SimpleNamespace(state="playing")])])
    await _play(hass, m, [3385])
    await asyncio.sleep(0); await hass.async_block_till_done()
    await _play(hass, m, [3386])
    assert got and got[0]["type"] == "final_credits" and got[0]["source"] == "server", got


async def test_nothing_while_demos_plays(hass: HomeAssistant) -> None:
    m = _mk(hass, {**TV, "at_credits": "pause"})
    m.entry = SimpleNamespace(runtime_data=SimpleNamespace(demos=SimpleNamespace(status=lambda tv: {"state": "playing"})))
    with patch("custom_components.plex_center.play.control", AsyncMock()) as ctl:
        await _play(hass, m, [3399, 3401])
    assert not ctl.called and any("held back: Demos" in x["message"] for x in eventlog.entries(hass))


async def test_play_next_waits_and_respects_plex_autoplay(hass: HomeAssistant) -> None:
    tv = {**TV, "at_credits": "next", "next_after_s": 2}
    m = _mk(hass, tv)
    with patch.object(mkmod.asyncio, "sleep", AsyncMock()):
        _player(hass, 3500, key="43")   # Plex's own autoplay moved on
        await m._play_next(tv, "42", 2)
    assert "already moved on" in eventlog.entries(hass)[-1]["message"]
    _player(hass, 3500, state="paused")
    with patch.object(mkmod.asyncio, "sleep", AsyncMock()):
        await m._play_next(tv, "42", 2)
    assert "cancelled: the player went paused" in eventlog.entries(hass)[-1]["message"]
    _player(hass, 3500)
    ep = SimpleNamespace(type="episode", parentIndex=2, index=5, show=lambda: SimpleNamespace(episodes=lambda: [
        SimpleNamespace(ratingKey=41, parentIndex=2, index=4), ep, SimpleNamespace(ratingKey=44, parentIndex=2, index=6)]))

    async def call(user, fn):
        return fn(SimpleNamespace(fetchItem=lambda k: ep))
    m.conn.async_call = call
    with patch.object(mkmod.asyncio, "sleep", AsyncMock()), \
            patch("custom_components.plex_center.services._resolve", AsyncMock(return_value={"key": "44", "show": "Harbor Lights", "season": 2, "episode": 6})) as res, \
            patch("custom_components.plex_center.play.start", AsyncMock()) as start:
        await m._play_next(tv, "42", 2)
    assert res.await_args.args[3] == "44" and start.called and "played Harbor Lights S2E6 after 2 s" in eventlog.entries(hass)[-1]["message"]


async def test_skip_intro_with_its_offset(hass: HomeAssistant) -> None:
    """Skip intro: Fast forward presses by the distance from the server's position, then where it landed."""
    pos = [34.0]
    m = _mk(hass, {**TV, "skip_intro": True, "intro_offset": 2},
            session=lambda: [SimpleNamespace(ratingKey=42, usernames=["Theater"], viewOffset=int(pos[0] * 1000), players=[SimpleNamespace(state="playing")])])

    async def ctl(h, tv, action, value=None):
        pos[0] += value
    _player(hass, 33)
    with patch("custom_components.plex_center.play.control", AsyncMock(side_effect=ctl)) as c, \
            patch.object(mkmod.asyncio, "sleep", AsyncMock()):
        msg = await m.skip_intro(m._tvs[0], "42", 90.0)
    assert c.await_args.args[2:] == ("skip", 56.0), "from the server's 0:34 to the intro's end, 1:30"
    assert "skipped +56 s from 0:34 (server) with Fast forward presses" in msg and "landed at 1:30 (+0 s from the intro's end)" in msg, msg


async def test_popup_goes_out_per_the_tv_setting(hass: HomeAssistant) -> None:
    from homeassistant.helpers.dispatcher import async_dispatcher_connect
    sent: list[Any] = []
    async_dispatcher_connect(hass, SIGNAL_MARKER, sent.append)
    m = _mk(hass, TV)
    await _play(hass, m, [29, 31])
    assert sent == [], "off by default"
    m._tvs = [{**TV, "marker_popup": "tv"}]
    m._fired.clear(); m._last.clear()
    await _play(hass, m, [29, 31])
    assert sent and sent[0]["popup"] == "tv" and sent[0]["tv"] == "th" and "Intro started" in sent[0]["text"]


async def test_settings_are_checked() -> None:
    import pytest

    from custom_components.plex_center.websocket import apply_tv_changes
    base = {"name": "T", "pipup": "media_player.p"}
    out = apply_tv_changes(base, {"at_credits": "pause", "credits_offset": -10, "next_after_s": 15, "skip_intro": True, "marker_popup": "admin"})
    assert out["at_credits"] == "pause" and out["credits_offset"] == -10 and out["skip_intro"] is True and out["marker_popup"] == "admin"
    assert "at_credits" not in apply_tv_changes(out, {"at_credits": ""}) and "credits_offset" not in apply_tv_changes(out, {"credits_offset": 0})
    with pytest.raises(ValueError):
        apply_tv_changes(base, {"at_credits": "explode"})
    with pytest.raises(ValueError):
        apply_tv_changes(base, {"credits_offset": 999})


async def test_related_automations(hass: HomeAssistant) -> None:
    from custom_components.plex_center.automations import related
    autos = [SimpleNamespace(entity_id="automation.dim", name="Dim when the SHIELD plays", raw_config={
                 "id": "1", "triggers": [{"trigger": "state", "entity_id": "media_player.plex_th", "to": "playing"}],
                 "actions": [{"action": "light.turn_off", "target": {"entity_id": "light.theater"}}]}),
             SimpleNamespace(entity_id="automation.credits", name="Credits", raw_config={
                 "id": "2", "triggers": [{"trigger": "event", "event_type": "plex_center_credits_started"}], "actions": []}),
             SimpleNamespace(entity_id="automation.other", name="Other", raw_config={"id": "3", "triggers": [{"trigger": "sun"}]})]
    hass.data["automation"] = SimpleNamespace(entities=autos)
    out = related(hass, [TV])
    assert [a["entity_id"] for a in out["tvs"]["th"]] == ["automation.dim"] and out["tvs"]["th"][0]["lights"] is True
    assert out["tvs"]["th"][0]["why"] == ["media_player.plex_th"]
    assert [a["entity_id"] for a in out["other"]] == ["automation.credits"] and out["other"][0]["why"] == ["Plex Center's events"]


async def test_demos_fall_back_to_the_lead_without_a_final_credits_marker() -> None:
    """A one-minute clip with no markers: the old lead from the end; the timing says which was used."""
    from custom_components.plex_center import demos as dm
    src = open(dm.__file__).read()
    assert '"point": getattr(self, "_point", "the lead")' in src
    assert 'self._point = f"lead {float(s[\'lead_s\']):g} s from the end"' in src
    assert 'fin and 0 < fin["start"] < dur' in src, "only a final-credits marker inside the clip moves the pause point"
