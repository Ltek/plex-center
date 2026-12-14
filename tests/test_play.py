"""Playback routes: the exact HA calls each route makes."""
import asyncio

from unittest.mock import AsyncMock, patch

import pytest
from homeassistant.core import ServiceCall
from homeassistant.exceptions import HomeAssistantError

from custom_components.plex_center import play

SID = "6d60735f617529a9a566eff288ef0f94d063ff80"
MOVIE = {"key": "720622", "type": "movie", "link": f"plex://libraries/{SID}/movie/x/720622"}


@pytest.fixture
def calls(hass):
    got = []
    async def handler(call: ServiceCall):
        got.append((call.domain, call.service, dict(call.data)))
        if call.service == "launch_app" and call.data.get("click") == "action-button-watchFromStart" and hass.data.get("no_restart"):
            raise HomeAssistantError("launch failed (404): action-button-watchFromStart not found")
        if call.service == "launch_app" and hass.data.get("not_on_screen", 0) > 0:
            hass.data["not_on_screen"] -= 1
            raise HomeAssistantError("launch failed (404): launched, but com.plexapp.android is not on screen within 45 s")
        if call.service == "turn_on" and hass.data.get("wakes"):
            ent = call.data["entity_id"]
            hass.states.async_set(ent, "on", dict(hass.states.get(ent).attributes))
    for dom, svc in [("pipup", "launch_app"), ("pipup", "send_key"), ("pipup", "seek"), ("androidtv", "adb_command"),
                     ("media_player", "play_media"), ("media_player", "media_pause"), ("media_player", "media_play"),
                     ("media_player", "media_seek"), ("media_player", "volume_up"), ("media_player", "volume_mute"),
                     ("media_player", "turn_on"), ("media_player", "turn_off")]:
        hass.services.async_register(dom, svc, handler)
    return got


def _pip(hass, playing=False):
    hass.states.async_set("media_player.pip", "playing" if playing else "on",
                          {"click_service": True, "click_packages": ["com.plexapp.android"], **({"media_duration": 5000} if playing else {})})


async def test_pipup_play_and_restart_fallback(hass, calls):
    _pip(hass)
    tv = {"name": "LR", "pipup": "media_player.pip"}
    assert await play.start(hass, tv, MOVIE) == "pipup"
    assert calls[-1][1] == "launch_app" and calls[-1][2]["click"] == "action-button-watch" and calls[-1][2]["method"] == "ok"
    hass.data["no_restart"] = True
    await play.start(hass, tv, MOVIE, "restart")
    assert [c[2].get("click") for c in calls[-2:]] == ["action-button-watchFromStart", "action-button-watch"]


async def test_play_writes_one_entry_in_plex_centers_log(hass, calls):
    """Each Play is one entry in Plex Center's own log (kept even at the Errors level): room, route, steps, total."""
    from custom_components.plex_center import eventlog
    _pip(hass)
    await play.start(hass, {"name": "LR", "pipup": "media_player.pip"}, {**MOVIE, "title": "Dune"})
    e = eventlog.entries(hass)[-1]
    assert e["level"] == "action" and e["tv"] == "LR" and e["action"] == "Play Dune (Play)", e
    m = e["message"]
    assert m.startswith("Room: none") and "Route: PiPup" in m and "PiPup open + press watch (" in m and m.endswith(" s"), m
    assert "done in" in m


async def test_a_failed_play_is_an_error_entry_with_its_steps(hass, calls):
    from custom_components.plex_center import eventlog
    _pip(hass)
    hass.data["not_on_screen"] = 5
    with patch("custom_components.plex_center.play.asyncio.sleep", AsyncMock()), pytest.raises(HomeAssistantError):
        await play.start(hass, {"name": "LR", "pipup": "media_player.pip"}, {**MOVIE, "title": "Dune"}, "restart")
    e = eventlog.entries(hass)[-1]
    assert e["level"] == "error" and e["action"] == "Play Dune (Start over)" and "FAILED after" in e["message"], e
    assert "Home (screensaver?), then retry" in e["message"]


async def test_pipup_sends_back_first_when_playing(hass, calls):
    _pip(hass, playing=True)
    with patch("asyncio.sleep"):
        await play.start(hass, {"pipup": "media_player.pip"}, MOVIE)
    assert [c[1] for c in calls] == ["send_key", "launch_app"] and calls[0][2]["key"] == "back"


async def test_plex_route_uses_play_media_with_user(hass, calls):
    hass.states.async_set("media_player.web", "idle", {"supported_features": 1 | 512 | 4096 | 16384})
    await play.start(hass, {"plex_client": "media_player.web", "plex_user": "LivingRoom"}, MOVIE, "restart")
    dom, svc, data = calls[-1]
    assert (dom, svc) == ("media_player", "play_media")
    assert data["media_content_id"] == 'plex://{"plex_key": 720622, "username": "LivingRoom", "offset": 0}'


async def test_adb_route(hass, calls):
    hass.states.async_set("media_player.adb", "idle", {})
    with patch("asyncio.sleep"):
        await play.start(hass, {"adb": "media_player.adb"}, MOVIE)
    cmds = [c[2]["command"] for c in calls]
    assert cmds[0].startswith("input keyevent KEYCODE_WAKEUP") and "CLOSE_SYSTEM_DIALOGS" in cmds[0]   # screensaver / boxes
    assert "am start" in cmds[1] and MOVIE["link"] in cmds[1] and cmds[2] == "input keyevent KEYCODE_DPAD_CENTER"


async def test_unsafe_link_refused(hass, calls):
    _pip(hass)
    with pytest.raises(HomeAssistantError):
        await play.start(hass, {"pipup": "media_player.pip"}, {**MOVIE, "link": "plex://libraries/x/movie/x/1'; reboot"})
    assert calls == []


async def test_controls(hass, calls):
    _pip(hass)
    tv = {"pipup": "media_player.pip"}
    await play.control(hass, tv, "stop")
    await play.control(hass, tv, "seek", 600)
    await play.control(hass, tv, "skip", -10)
    assert [(c[1], c[2].get("key") or c[2].get("seek_position") or c[2].get("offset")) for c in calls] == [
        ("send_key", "back"), ("media_seek", 600), ("seek", -10)]
    hass.states.async_set("media_player.adb", "idle", {})
    with pytest.raises(HomeAssistantError):
        await play.control(hass, {"adb": "media_player.adb"}, "seek", 600)


async def test_volume_power_and_trailer(hass, calls):
    _pip(hass)
    tv = {"pipup": "media_player.pip"}
    await play.control(hass, tv, "volume_up")
    await play.control(hass, tv, "mute")
    await play.control(hass, tv, "power_on")
    assert [c[1] for c in calls] == ["volume_up", "volume_mute", "turn_on"] and calls[1][2]["is_volume_muted"] is True
    hass.states.async_set("media_player.adb", "idle", {})
    await play.control(hass, {"adb": "media_player.adb"}, "power_off")
    assert calls[-1][2]["command"] == "input keyevent KEYCODE_SLEEP"
    assert [c[1] for c in calls[-1:]] == ["adb_command"]
    await play.trailer(hass, tv, url="https://www.youtube.com/watch?v=abcdefghijk")
    assert calls[-1][1] == "launch_app" and calls[-1][2]["uri"].startswith("https://www.youtube.com/")
    await play.trailer(hass, tv, url="https://www.youtube.com/results?search_query=Bill%20%26%20Ted%201989%20trailer")
    assert "search_query" in calls[-1][2]["uri"]
    with pytest.raises(HomeAssistantError):
        await play.trailer(hass, tv, url="https://evil.example/x'; reboot")
    with pytest.raises(HomeAssistantError):
        await play.trailer(hass, tv, url="https://www.youtube.com/watch?v=x'; reboot")


async def test_power_off_is_never_a_deep_sleep(hass, calls):
    """Only ADB's sleep key or the Android TV Remote's Power key: never turn_off on PiPup (deep sleep on TCLs)."""
    _pip(hass)
    with pytest.raises(HomeAssistantError, match="only be turned off with its remote"):
        await play.control(hass, {"name": "LR", "pipup": "media_player.pip", "plex_client": "media_player.plex"}, "power_off")
    assert calls == []
    hass.states.async_set("media_player.atvr", "on", {})
    await play.control(hass, {"pipup": "media_player.pip", "remote": "media_player.atvr"}, "power_off")
    assert calls[-1][:2] == ("media_player", "turn_off") and calls[-1][2]["entity_id"] == "media_player.atvr"
    hass.states.async_set("media_player.adb", "idle", {})
    await play.control(hass, {"pipup": "media_player.pip", "adb": "media_player.adb", "remote": "media_player.atvr"}, "power_off")
    assert calls[-1][2]["command"] == "input keyevent KEYCODE_SLEEP"
    assert not any(c[1] == "turn_off" and c[2]["entity_id"] == "media_player.pip" for c in calls)
    assert play.can_power_off({"pipup": "x"}) is False and play.can_power_off({"adb": "x"}) is True


async def test_off_tv_with_stale_plex_session_wakes_and_never_presses_back(hass, calls):
    """TV off, Plex still says paused (the app is gone): turn on, close the screensaver, launch. No Back."""
    hass.data["wakes"] = True
    hass.states.async_set("media_player.pip", "off", {"click_service": True, "click_packages": ["com.plexapp.android"]})
    hass.states.async_set("media_player.plex", "paused", {"media_duration": 2626, "media_content_id": "721605"})
    tv = {"name": "LR", "pipup": "media_player.pip", "plex_client": "media_player.plex"}
    with patch("asyncio.sleep"):
        await play.start(hass, tv, MOVIE)
    assert [(c[1], c[2].get("key")) for c in calls] == [("turn_on", None), ("turn_on", None), ("launch_app", None)]
    assert calls[-1][2]["wait"] == 30


async def test_plex_not_on_screen_retries_after_home_then_says_so(hass, calls):
    _pip(hass)
    tv = {"name": "Living Room TV", "pipup": "media_player.pip"}
    hass.data["not_on_screen"] = 1
    with patch("asyncio.sleep"):
        await play.start(hass, tv, MOVIE)
    assert [c[1] for c in calls] == ["turn_on", "launch_app", "send_key", "launch_app"] and calls[2][2]["key"] == "home"
    calls.clear()
    hass.data["not_on_screen"] = 2
    with patch("asyncio.sleep"), pytest.raises(HomeAssistantError, match="Plex didn't open on Living Room TV. Try again."):
        await play.start(hass, tv, MOVIE)


async def test_resume_records(hass):
    """Saved when the TV goes off while something plays; kept while the stale paused session shows; dropped
    when something really plays again."""
    from custom_components.plex_center.resume import Resumes

    tv = {"id": "living_room_tv", "pipup": "media_player.pip", "adb": "media_player.adb", "plex_client": "media_player.plex"}
    hass.states.async_set("media_player.pip", "on", {})
    hass.states.async_set("media_player.adb", "on", {})
    hass.states.async_set("media_player.plex", "paused", {"media_content_id": "721605", "media_duration": 2626, "media_position": 389,
                                                          "media_series_title": "The Daily Show", "media_title": "November 16, 2026",
                                                          "media_season": 31, "media_episode": 131})
    res = Resumes(hass, "e1")
    await res.async_load()
    res.track([tv])
    hass.states.async_set("media_player.pip", "off", {})
    hass.states.async_set("media_player.adb", "off", {})
    await hass.async_block_till_done()
    rec = res.get("living_room_tv")
    assert rec and rec["kind"] == "plex" and rec["key"] == "721605" and rec["position"] == 389 and rec["show"] == "The Daily Show"
    hass.states.async_set("media_player.pip", "on", {})          # woken: Plex still shows the same paused session
    await hass.async_block_till_done()
    assert res.get("living_room_tv")
    hass.states.async_set("media_player.plex", "playing", {"media_content_id": "721605", "media_duration": 2626})
    await hass.async_block_till_done()
    assert res.get("living_room_tv") is None
    # another app: kept with its package when the TV goes off
    hass.states.async_set("media_player.plex", "idle", {})
    hass.states.async_set("media_player.pip", "playing", {"app_name": "HBO Max", "media_title": "Dune", "media_duration": 9000})
    hass.states.async_set("media_player.adb", "playing", {"app_id": "com.hbo.hbonow"})
    await hass.async_block_till_done()
    hass.states.async_set("media_player.pip", "off", {})
    hass.states.async_set("media_player.adb", "off", {})
    await hass.async_block_till_done()
    rec = res.get("living_room_tv")
    assert rec["kind"] == "app" and rec["app"] == "HBO Max" and rec["app_id"] == "com.hbo.hbonow"
    res.forget_key("1")
    assert res.get("living_room_tv")
    res.forget("living_room_tv")
    assert res.all() == {}
    res.stop()


async def test_resume_service(hass, calls):
    from types import SimpleNamespace

    from custom_components.plex_center import services
    from custom_components.plex_center.resume import Resumes

    res = Resumes(hass, "e2")
    res.data = {"lr": {"kind": "plex", "key": "721605", "at": "2099-01-01T00:00:00+00:00"}}
    entry = SimpleNamespace(runtime_data=SimpleNamespace(resumes=res))
    tv = {"id": "lr", "name": "Living Room TV", "pipup": "media_player.pip"}
    started = []

    async def fake_start(_h, _tv, item, mode):
        started.append((item["key"], mode))

    async def fake_resolve(_h, _e, _tv, key, _title, _mode):
        return {"key": key}

    with patch.object(services, "find_tv", return_value=(entry, tv)), patch.object(services, "start", fake_start), \
            patch.object(services, "_resolve", fake_resolve):
        services.async_register(hass)
        await hass.services.async_call("plex_center", "resume", {"tv": "lr"}, blocking=True)
        assert started == [("721605", "play")] and res.data == {}
        with pytest.raises(HomeAssistantError, match="Nothing to resume"):
            await hass.services.async_call("plex_center", "resume", {"tv": "lr"}, blocking=True)


async def test_pipup_wait_limit_is_followed(hass, calls):
    """PiPup allows "wait" up to some limit: a lower one than ours is read from its error and used."""
    import voluptuous as vol
    got = []

    async def launch(call):
        got.append(call.data["wait"])
    _pip(hass)
    hass.services.async_register("pipup", "launch_app", launch,
                                 schema=vol.Schema({vol.Optional("wait"): vol.All(int, vol.Range(max=20))}, extra=vol.ALLOW_EXTRA))
    old = play.PIPUP_WAIT[0]
    try:
        assert await play.start(hass, {"name": "LR", "pipup": "media_player.pip"}, MOVIE) == "pipup"
        assert got == [20] and play.PIPUP_WAIT[0] == 20
    finally:
        play.PIPUP_WAIT[0] = old


async def test_no_media_session_falls_back_to_skip_keys(hass, calls):
    """Plex on the SHIELD publishes no media session: PiPup can't seek, so Fast forward / Rewind presses do it."""
    from homeassistant.exceptions import HomeAssistantError
    keys = []

    async def no_session(call):
        raise HomeAssistantError("Shield: media/seek failed (404): nothing is playing")

    async def send_key(call):
        keys.append(call.data["key"])
    _pip(hass)
    for svc in ("seek", "media_seek"):
        hass.services.async_register("pipup" if svc == "seek" else "media_player", svc, no_session)
    hass.services.async_register("pipup", "send_key", send_key)
    hass.states.async_set("media_player.plex", "paused", {"media_position": 600, "media_duration": 3600})
    tv = {"name": "Theater", "pipup": "media_player.pip", "plex_client": "media_player.plex"}
    with patch("asyncio.sleep"):
        await play.control(hass, tv, "skip", 30)
        assert keys == ["fast_forward"], "+30 = one press (Plex's default 30 s)"
        keys.clear(); await play.control(hass, tv, "skip", -10)
        assert keys == ["rewind"]
        play._LAST_SEEK.clear(); keys.clear(); await play.control(hass, tv, "skip", 10)
        assert keys == ["fast_forward", "rewind", "rewind"], "+10 with skips of 30 / 10"
        play._LAST_SEEK.clear(); keys.clear(); await play.control(hass, tv, "seek", 720)          # 600 → 720: 4 × 30 s
        assert keys[:4] == ["fast_forward"] * 4, "the first round (the fake doesn't move: a second round, then it gives up)"
        play._LAST_SEEK.clear(); keys.clear(); await play.control(hass, {**tv, "skip_back": 30}, "seek", 300)   # back 300 s at 30 s a press
        assert keys[:10] == ["rewind"] * 10
    adb = []

    async def adb_cmd(call):
        adb.append(call.data["command"])
    hass.services.async_register("androidtv", "adb_command", adb_cmd)
    hass.states.async_set("media_player.adb", "idle")
    keys.clear(); play._LAST_SEEK.clear()
    with patch("asyncio.sleep"):
        await play.control(hass, {**tv, "adb": "media_player.adb"}, "seek", 720)
    ff = "KEYCODE_MEDIA_FAST_FORWARD"
    assert keys == [] and adb[:2] == ["input keyevent " + " ".join([ff] * 3), "input keyevent " + ff], "with ADB: groups of 3"


def test_skip_plan():
    assert play.skip_plan(10, 30, 10) == (1, 2)
    assert play.skip_plan(30, 30, 10) == (1, 0)
    assert play.skip_plan(-30, 30, 10) == (0, 3)
    assert play.skip_plan(130, 30, 10) == (5, 2)
    assert play.skip_plan(4, 30, 10) == (0, 0), "nearer to stay put"


async def test_back_falls_back_to_adb(hass, calls):
    """PiPup's Back needs its accessibility service (off on the SHIELD): ADB presses it."""
    from homeassistant.exceptions import HomeAssistantError
    adb = []

    async def no_access(call):
        raise HomeAssistantError("Shield: back needs the accessibility service")

    async def adb_cmd(call):
        adb.append(call.data["command"])
    _pip(hass)
    hass.services.async_register("pipup", "send_key", no_access)
    hass.services.async_register("androidtv", "adb_command", adb_cmd)
    hass.states.async_set("media_player.adb", "idle")
    await play.control(hass, {"name": "Theater", "pipup": "media_player.pip", "adb": "media_player.adb"}, "stop")
    assert adb == ["input keyevent KEYCODE_BACK"]


async def test_volume_goes_to_the_volume_player(hass, calls):
    """A TV with a volume player (StormAudio): the volume buttons change its volume, not the TV's."""
    _pip(hass)
    hass.states.async_set("media_player.storm", "on", {"is_volume_muted": False})
    tv = {"name": "Theater", "pipup": "media_player.pip", "volume_entity": "media_player.storm"}
    await play.control(hass, tv, "volume_up")
    await play.control(hass, tv, "mute")
    assert [(c[1], c[2]["entity_id"]) for c in calls[-2:]] == [("volume_up", "media_player.storm"), ("volume_mute", "media_player.storm")]
    assert calls[-1][2]["is_volume_muted"] is True


async def test_volume_set(hass, calls):
    got = []

    async def vs(call):
        got.append(dict(call.data))
    hass.services.async_register("media_player", "volume_set", vs)
    hass.states.async_set("media_player.storm", "on")
    await play.control(hass, {"name": "Theater", "pipup": "media_player.pip", "volume_entity": "media_player.storm"}, "volume_set", 0.42)
    assert got == [{"volume_level": 0.42, "entity_id": "media_player.storm"}]


async def test_no_response_retries_over_adb(hass):
    """Play / pause, skips (10 s and 30 s alike) and seek: nothing changed on the TV within 2 s → sent again over ADB."""
    from datetime import datetime, timezone
    adb, sent, respond = [], [], {"on": False}
    plex = "media_player.plex"

    def set_plex(state, pos):
        hass.states.async_set(plex, state, {"media_position": pos, "media_duration": 3600,
                                             "media_position_updated_at": datetime.now(timezone.utc).isoformat()})

    async def svc(call):
        sent.append(call.service)
        st = hass.states.get(plex)
        if not respond["on"]:
            if st and "media_position" in st.attributes:   # the Plex player reports again a moment later: nothing moved
                set_plex(st.state, st.attributes["media_position"])
            return
        if call.service == "media_play_pause":
            set_plex("playing" if st.state == "paused" else "paused", st.attributes["media_position"])
        elif call.service == "seek":
            set_plex(st.state, st.attributes["media_position"] + call.data["offset"])
        elif call.service == "media_seek":
            set_plex(st.state, call.data["seek_position"])

    async def adb_cmd(call):
        adb.append(call.data["command"])
    hass.services.async_register("media_player", "media_play_pause", svc)
    hass.services.async_register("media_player", "media_seek", svc)
    hass.services.async_register("pipup", "seek", svc)
    hass.services.async_register("androidtv", "adb_command", adb_cmd)
    _pip(hass, playing=True)   # PiPup reports the playback (a TCL): its own commands, retried over ADB
    hass.states.async_set("media_player.adb", "idle")
    tv = {"name": "Theater", "pipup": "media_player.pip", "plex_client": plex, "adb": "media_player.adb"}
    with patch("asyncio.sleep"):
        set_plex("paused", 600)
        await play.control(hass, tv, "play_pause")
        assert adb == ["input keyevent KEYCODE_MEDIA_PLAY"], "play / pause ignored while paused → the explicit Play key, never the toggle"
        for delta, keys in [(30, ["KEYCODE_MEDIA_FAST_FORWARD"]), (-30, ["KEYCODE_MEDIA_REWIND"] * 3),
                            (10, ["KEYCODE_MEDIA_FAST_FORWARD", "KEYCODE_MEDIA_REWIND", "KEYCODE_MEDIA_REWIND"]), (-10, ["KEYCODE_MEDIA_REWIND"])]:
            adb.clear(); play._LAST_SEEK.clear(); set_plex("paused", 600)
            await play.control(hass, tv, "skip", delta)
            assert adb == ["input keyevent " + " ".join(keys)], f"skip {delta:+} ignored → ADB presses"
        adb.clear(); play._LAST_SEEK.clear(); set_plex("paused", 600)
        await play.control(hass, tv, "seek", 720)
        ff = "KEYCODE_MEDIA_FAST_FORWARD"
        assert adb[:2] == ["input keyevent " + " ".join([ff] * 3), "input keyevent " + ff], "seek ignored → ADB presses, in groups"
        assert play.keys_first(hass, tv), "learned: PiPup's commands don't take here"
        hass.data.pop(play._KEYS_KEY, None)   # a TV where PiPup works (the TCLs)
        respond["on"] = True
        for action, value in [("play_pause", None), ("skip", 30), ("skip", -10), ("seek", 900)]:
            adb.clear(); play._LAST_SEEK.clear(); set_plex("paused", 600)
            await play.control(hass, tv, action, value)
            assert adb == [], f"{action} {value}: the TV responded, nothing sent again"
    hass.data.pop(play._KEYS_KEY, None)
    hass.states.async_set(plex, "on", {})   # nothing playing: can't tell, no retry
    _pip(hass)
    adb.clear(); respond["on"] = False
    with patch("asyncio.sleep"):
        await play.control(hass, tv, "play_pause")
    assert adb == []



async def test_move_retry_presses_only_what_is_missing(hass):
    """A slow skip that half landed: only the rest is pressed. No fresh report: nothing is pressed (no overshoot)."""
    from datetime import datetime, timezone
    adb, plex, mode = [], "media_player.plex", {"v": "half"}

    def set_plex(state, pos):
        hass.states.async_set(plex, state, {"media_position": pos, "media_duration": 3600,
                                             "media_position_updated_at": datetime.now(timezone.utc).isoformat()})

    async def seek(call):
        st = hass.states.get(plex)
        if mode["v"] == "half":
            set_plex(st.state, st.attributes["media_position"] + 30)   # +30 of a +90 skip landed

    async def adb_cmd(call):
        adb.append(call.data["command"])
    hass.services.async_register("pipup", "seek", seek)
    hass.services.async_register("androidtv", "adb_command", adb_cmd)
    _pip(hass, playing=True)   # PiPup reports the playback (a TCL): its own commands, retried over ADB
    hass.states.async_set("media_player.adb", "idle")
    tv = {"name": "Theater", "pipup": "media_player.pip", "plex_client": plex, "adb": "media_player.adb"}
    with patch("asyncio.sleep"):
        set_plex("paused", 600)
        await play.control(hass, tv, "skip", 90)
        assert adb == ["input keyevent KEYCODE_MEDIA_FAST_FORWARD KEYCODE_MEDIA_FAST_FORWARD"], adb
        adb.clear(); play._LAST_SEEK.clear(); mode["v"] = "silent"; set_plex("paused", 600)
        await play.control(hass, tv, "skip", 90)
        assert adb == ["input keyevent " + " ".join(["KEYCODE_MEDIA_FAST_FORWARD"] * 3)], "PiPup's seek showed nothing: the whole jump with keys"
        assert play.keys_first(hass, tv), "and learned"


def test_auto_route_skips_the_plex_remote_when_pipup_or_adb_is_there(hass):
    from homeassistant.components.media_player import MediaPlayerEntityFeature as F
    from custom_components.plex_center.tvs import route_for
    hass.states.async_set("media_player.plex", "playing", {"supported_features": int(F.PAUSE | F.PLAY | F.PLAY_MEDIA)})
    hass.states.async_set("media_player.adb", "idle")
    assert route_for(hass, {"plex_client": "media_player.plex", "adb": "media_player.adb"}) == "adb"
    assert route_for(hass, {"plex_client": "media_player.plex"}) == "plex", "nothing else: the Plex remote"


def test_plex_player_gets_no_commands_it_doesnt_claim(hass):
    from homeassistant.components.media_player import MediaPlayerEntityFeature as F
    from custom_components.plex_center.tvs import route_for
    shield = int(F.PLAY_MEDIA | F.BROWSE_MEDIA)   # what the SHIELD's Plex app claims
    hass.states.async_set("media_player.plex", "playing", {"supported_features": shield})
    assert route_for(hass, {"plex_client": "media_player.plex"}) is None, "Auto: nothing to control it with"
    assert route_for(hass, {"plex_client": "media_player.plex", "route": "plex"}) is None, "chosen in TV settings: still not"
    hass.states.async_set("media_player.plex", "playing", {"supported_features": int(F.PAUSE | F.PLAY | F.PLAY_MEDIA)})
    assert route_for(hass, {"plex_client": "media_player.plex", "route": "plex"}) == "plex"


async def test_volume_never_goes_to_a_plex_player_without_volume(hass):
    from homeassistant.components.media_player import MediaPlayerEntityFeature as F
    hass.states.async_set("media_player.plex", "playing", {"supported_features": int(F.PLAY_MEDIA)})
    with pytest.raises(Exception, match="No player to change the volume"):
        await play.control(hass, {"name": "T", "plex_client": "media_player.plex", "route": "plex"}, "volume_up")



async def test_back_first_false_opens_over_the_paused_player(hass):
    """Demos: no Back before the next clip; Back only if opening over the paused player fails."""
    calls, fail = [], {"n": 0}

    async def svc(call):
        calls.append((call.service, call.data.get("key") or call.data.get("click")))
        if call.service == "launch_app" and fail["n"]:
            fail["n"] -= 1
            raise HomeAssistantError("launch failed (404): launched, but com.plexapp.android is not on screen within 45 s")
    for s_ in ("launch_app", "send_key"):
        hass.services.async_register("pipup", s_, svc)
    _pip(hass)
    hass.states.async_set("media_player.plex", "paused", {"media_position": 63, "media_content_id": "1"})
    tv = {"name": "Theater", "pipup": "media_player.pip", "plex_client": "media_player.plex"}
    item = {"key": "2", "title": "Clip 2", "link": f"plex://libraries/{SID}/movie/x/2"}
    with patch("asyncio.sleep"), patch.object(play, "wake", AsyncMock(return_value=False)):
        await play.start(hass, tv, item, "play", start_room=False, back_first=False)
        assert ("send_key", "back") not in calls, calls
        calls.clear(); fail["n"] = 1
        await play.start(hass, tv, item, "play", start_room=False, back_first=False)
        assert ("send_key", "back") in calls, "it didn't open over the player: Back, then again"



async def test_shield_media_keys_at_once(hass):
    """PiPup doesn't report the playback (the SHIELD's Plex app): play / pause / skip go straight to media keys."""
    from datetime import datetime, timezone
    adb, pip_calls = [], []

    async def adb_cmd(call):
        adb.append(call.data["command"])

    async def pip_svc(call):
        pip_calls.append(call.service)
    hass.services.async_register("androidtv", "adb_command", adb_cmd)
    for d, s_ in (("media_player", "media_pause"), ("media_player", "media_play"), ("pipup", "seek"), ("media_player", "media_seek")):
        hass.services.async_register(d, s_, pip_svc)
    _pip(hass)   # PiPup "on" while Plex plays
    hass.states.async_set("media_player.adb", "idle")
    hass.states.async_set("media_player.plex", "playing", {"media_position": 600, "media_duration": 3600,
                                                            "media_position_updated_at": datetime.now(timezone.utc).isoformat()})
    tv = {"name": "Theater", "pipup": "media_player.pip", "plex_client": "media_player.plex", "adb": "media_player.adb"}
    with patch("asyncio.sleep"):
        await play.control(hass, tv, "pause")
        await play.control(hass, tv, "play_pause")
        await play.control(hass, tv, "skip", 30)
        await play.control(hass, tv, "skip", -10)
    assert pip_calls == [], "nothing sent to PiPup's player, which can't do it here"
    assert adb == ["input keyevent KEYCODE_MEDIA_PAUSE", "input keyevent KEYCODE_MEDIA_PAUSE",
                   "input keyevent KEYCODE_MEDIA_FAST_FORWARD", "input keyevent KEYCODE_MEDIA_REWIND"], adb


async def test_shield_keys_through_the_android_tv_remote(hass):
    from homeassistant.helpers import device_registry as dr, entity_registry as er
    from pytest_homeassistant_custom_component.common import MockConfigEntry
    sent = []

    async def send(call):
        sent.append(call.data["command"])
        if call.data["command"] == "MEDIA_PLAY":   # the TV took it
            hass.states.async_set("media_player.plex", "playing", {"media_position": 600, "media_duration": 3600})
    hass.services.async_register("remote", "send_command", send)
    hass.services.async_register("androidtv", "adb_command", lambda call: sent.append(("adb", call.data["command"])))
    entry = MockConfigEntry(domain="androidtv_remote")
    entry.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, identifiers={("androidtv_remote", "shield")})
    reg = er.async_get(hass)
    mp = reg.async_get_or_create("media_player", "androidtv_remote", "shield_mp", device_id=dev.id, config_entry=entry)
    rm = reg.async_get_or_create("remote", "androidtv_remote", "shield_rm", device_id=dev.id, config_entry=entry)
    hass.states.async_set(mp.entity_id, "on")
    hass.states.async_set(rm.entity_id, "on")
    _pip(hass)
    hass.states.async_set("media_player.adb", "idle")
    hass.states.async_set("media_player.plex", "paused", {"media_position": 600, "media_duration": 3600})
    tv = {"name": "Theater", "pipup": "media_player.pip", "plex_client": "media_player.plex", "adb": "media_player.adb", "remote": mp.entity_id}
    with patch("asyncio.sleep"):
        await play.control(hass, tv, "play_pause")
        await play.control(hass, tv, "skip", 30)
    assert sent == ["MEDIA_PLAY", ["MEDIA_FAST_FORWARD"]], sent


async def test_learns_keys_first_after_one_retry(hass):
    """The SHIELD with a PiPup that reports the playback but ignores pause: one slow retry, then keys at once."""
    from datetime import datetime, timezone
    adb, pip_calls = [], []
    plex = "media_player.plex"

    def set_plex(state):
        hass.states.async_set(plex, state, {"media_position": 600, "media_duration": 3600,
                                             "media_position_updated_at": datetime.now(timezone.utc).isoformat()})

    async def adb_cmd(call):
        adb.append(call.data["command"])
        set_plex("paused" if "PAUSE" in call.data["command"] else "playing")

    async def pip_svc(call):
        pip_calls.append(call.service)
        set_plex(hass.states.get(plex).state)   # reported again, nothing changed
    hass.services.async_register("androidtv", "adb_command", adb_cmd)
    hass.services.async_register("media_player", "media_pause", pip_svc)
    hass.services.async_register("media_player", "media_play", pip_svc)
    _pip(hass, playing=True)
    hass.states.async_set("media_player.adb", "idle")
    tv = {"name": "Theater", "pipup": "media_player.pip", "plex_client": plex, "adb": "media_player.adb"}
    with patch("asyncio.sleep"):
        set_plex("playing")
        await play.control(hass, tv, "pause")
        assert pip_calls == ["media_pause"] and adb == ["input keyevent KEYCODE_MEDIA_PAUSE"], "first: PiPup, then the ADB retry"
        assert play.keys_first(hass, tv)
        pip_calls.clear(); adb.clear()
        await play.control(hass, tv, "play")
    assert pip_calls == [] and adb == ["input keyevent KEYCODE_MEDIA_PLAY"], "then: the key at once"


def _remote_dev(hass):
    """An Android TV Remote device with its media player and remote.* entity."""
    from homeassistant.helpers import device_registry as dr, entity_registry as er
    from pytest_homeassistant_custom_component.common import MockConfigEntry
    entry = MockConfigEntry(domain="androidtv_remote")
    entry.add_to_hass(hass)
    dev = dr.async_get(hass).async_get_or_create(config_entry_id=entry.entry_id, identifiers={("androidtv_remote", "x")})
    reg = er.async_get(hass)
    mp = reg.async_get_or_create("media_player", "androidtv_remote", "x_mp", device_id=dev.id, config_entry=entry)
    rm = reg.async_get_or_create("remote", "androidtv_remote", "x_rm", device_id=dev.id, config_entry=entry)
    hass.states.async_set(mp.entity_id, "on")
    hass.states.async_set(rm.entity_id, "on")
    return mp.entity_id, rm.entity_id


async def test_seek_presses_in_one_adb_batch_jumps_on_the_remote(hass):
    from datetime import datetime, timezone
    sent = []
    hass.services.async_register("remote", "send_command", lambda call: sent.append(("remote", call.data["command"])))
    hass.services.async_register("androidtv", "adb_command", lambda call: sent.append(("adb", call.data["command"])))
    mp, _rm = _remote_dev(hass)
    _pip(hass)
    hass.states.async_set("media_player.adb", "idle")
    hass.states.async_set("media_player.plex", "playing", {"media_position": 640, "media_duration": 3600,
                                                            "media_position_updated_at": datetime.now(timezone.utc).isoformat()})
    tv = {"name": "LR", "pipup": "media_player.pip", "plex_client": "media_player.plex", "adb": "media_player.adb", "remote": mp}
    with patch("asyncio.sleep"):
        await play.control(hass, tv, "skip", 30)
        play._LAST_SEEK.clear()
        await play.control(hass, tv, "seek", 300)
    await hass.async_block_till_done()
    assert sent[0] == ("remote", ["MEDIA_FAST_FORWARD"]), "a jump: the Remote"
    seek = [c for w, c in sent[1:] if w == "adb"]
    assert seek and all(c.count("KEYCODE_MEDIA_REWIND") <= 3 for c in seek) and sum(c.count("KEYCODE_MEDIA_REWIND") for c in seek) >= 30, "a seek: ADB, groups of 3"


async def test_command_mapping_overrides(hass):
    from datetime import datetime, timezone
    sent = []
    for d, s_ in (("remote", "send_command"), ("androidtv", "adb_command"), ("media_player", "media_pause"),
                  ("media_player", "turn_on"), ("pipup", "send_key"), ("pipup", "seek")):
        hass.services.async_register(d, s_, lambda call, d=d, s_=s_: sent.append((d, s_, call.data.get("command") or call.data.get("key") or call.data.get("offset"))))
    mp, _rm = _remote_dev(hass)
    _pip(hass, playing=True)
    hass.states.async_set("media_player.adb", "idle")
    hass.states.async_set("media_player.plex", "playing", {"media_position": 600, "media_duration": 3600,
                                                            "media_position_updated_at": datetime.now(timezone.utc).isoformat()})
    tv = {"name": "LR", "pipup": "media_player.pip", "plex_client": "media_player.plex", "adb": "media_player.adb", "remote": mp,
          "cmd_map": {"playpause": "adb", "stop": "remote", "jump": "pipup", "wake": "remote", "sleep": "pipup"}}
    with patch("asyncio.sleep"):
        await play.control(hass, tv, "play_pause")
        await play.control(hass, tv, "stop")
        await play.control(hass, tv, "skip", -10)
        await play.power_on(hass, tv)
        await play.power_off(hass, tv)
    await hass.async_block_till_done()
    assert sent == [("androidtv", "adb_command", "input keyevent KEYCODE_MEDIA_PAUSE"), ("remote", "send_command", "BACK"),
                    ("pipup", "seek", -10.0), ("media_player", "turn_on", None), ("pipup", "send_key", "sleep")], sent


def test_cmd_map_checked_and_described(hass):
    assert play.check_cmd_map({"playpause": "remote", "stop": "auto"}) == {"playpause": "remote"}
    for bad in ({"warp": "adb"}, {"home": "plex"}, "x"):
        with pytest.raises(ValueError):
            play.check_cmd_map(bad)
    _pip(hass)
    hass.states.async_set("media_player.adb", "idle")
    tv = {"name": "T", "pipup": "media_player.pip", "adb": "media_player.adb", "cmd_map": {"seek": "adb"}}
    d = {x["id"]: x for x in play.describe_commands(hass, tv)}
    assert d["seek"]["set"] == "adb" and d["playpause"]["set"] == "auto" and "remote" not in d["playpause"]["choices"]
    assert d["sleep"]["auto"].startswith("ADB") and set(d) == set(play.CMD_ACTIONS)


async def test_remote_first_even_where_pipup_sees_the_playback(hass):
    """The Living Room: PiPup reports the playback, but the Android TV Remote goes first (0.4 s on both TVs)."""
    from datetime import datetime, timezone
    sent = []
    plex = "media_player.plex"

    def set_plex(state):
        hass.states.async_set(plex, state, {"media_position": 600, "media_duration": 3600,
                                             "media_position_updated_at": datetime.now(timezone.utc).isoformat()})

    async def remote(call):
        sent.append(("remote", call.data["command"]))
        if call.data["command"] == "MEDIA_PAUSE" and not hass.data.get("deaf"):
            set_plex("paused")

    async def adb(call):
        sent.append(("adb", call.data["command"]))
        set_plex("paused")
    hass.services.async_register("remote", "send_command", remote)
    hass.services.async_register("androidtv", "adb_command", adb)
    for d, s_ in (("media_player", "media_pause"), ("pipup", "seek"), ("pipup", "send_key")):
        hass.services.async_register(d, s_, lambda call, s_=s_: sent.append(("pipup", s_)))
    mp, _rm = _remote_dev(hass)
    _pip(hass, playing=True)
    hass.states.async_set("media_player.adb", "idle")
    tv = {"name": "LR", "pipup": "media_player.pip", "plex_client": plex, "adb": "media_player.adb", "remote": mp}
    with patch("asyncio.sleep"):
        set_plex("playing")
        await play.control(hass, tv, "pause")
        assert sent == [("remote", "MEDIA_PAUSE")], sent
        set_plex("playing"); sent.clear()
        await play.control(hass, tv, "skip", -10)
        await play.control(hass, tv, "stop")
        await play.control(hass, tv, "home")
        assert sent == [("remote", ["MEDIA_REWIND"]), ("remote", "BACK"), ("remote", "HOME")], sent
        set_plex("playing"); sent.clear(); hass.data["deaf"] = True
        await play.control(hass, tv, "pause")
    assert sent == [("remote", "MEDIA_PAUSE"), ("adb", "input keyevent KEYCODE_MEDIA_PAUSE")], "didn't take: ADB once"
    assert not play.keys_first(hass, tv), "nothing about PiPup learned"


async def test_play_with_offset_sets_the_progress_then_resumes(hass):
    from custom_components.plex_center import services
    got = []

    class Item:
        def updateProgress(self, ms, state):
            got.append((ms, state))

    class Server:
        def fetchItem(self, key):
            return Item()

    class Conn:
        async def async_call(self, user, fn):
            return fn(Server())

    class Entry:
        class runtime_data:
            conn = Conn()
    item = {"key": "5"}
    with patch("asyncio.sleep"):
        await services._resume_at(hass, Entry, {"name": "LR"}, item, 300)
    assert got == [(300000, "stopped")] and item["offset"] == 300


async def test_keys_go_by_the_android_tv_remote_else_adb(hass):
    sent = []
    hass.services.async_register("remote", "send_command", lambda call: sent.append(("remote", call.data["command"])))
    hass.services.async_register("androidtv", "adb_command", lambda call: sent.append(("adb", call.data["command"])))
    mp, _rm = _remote_dev(hass)
    hass.states.async_set("media_player.adb", "idle")
    with patch("asyncio.sleep"):
        await play.control(hass, {"name": "LR", "adb": "media_player.adb", "remote": mp}, "up")
        await play.control(hass, {"name": "LR", "adb": "media_player.adb", "remote": mp}, "captions")
        await play.control(hass, {"name": "T", "adb": "media_player.adb"}, "select")
    await hass.async_block_till_done()
    assert sent == [("remote", "DPAD_UP"), ("remote", "CAPTIONS"), ("adb", "input keyevent KEYCODE_DPAD_CENTER")], sent


async def test_sleep_timer_runs_its_calls_then_turns_off(hass):
    from custom_components.plex_center import sleep
    order = []
    hass.services.async_register("scene", "turn_on", lambda call: order.append(("scene", call.data["entity_id"])))
    hass.services.async_register("input_select", "select_option", lambda call: order.append(("select", call.data["option"])))
    with patch("custom_components.plex_center.play.power_off", AsyncMock(side_effect=lambda *a, **k: order.append("off"))):
        sleep.start(hass, {"id": "t", "name": "T"}, minutes=1, run=[{"domain": "scene", "service": "turn_on", "data": {"entity_id": "scene.goodnight"}},
                                                                {"domain": "input_select", "service": "select_option", "data": {"entity_id": "input_select.s", "option": "Off"}}])
        await sleep._fire(hass, {"id": "t", "name": "T"})
    assert order == [("scene", "scene.goodnight"), ("select", "Off"), "off"], order


def test_sleep_timer_run_only_takes_button_services():
    import voluptuous as vol
    from custom_components.plex_center.services import SLEEP_SCHEMA
    ok = SLEEP_SCHEMA({"tv": "T", "minutes": 30, "run": [{"domain": "scene", "service": "turn_on", "data": {"entity_id": "scene.x"}}]})
    assert ok["run"][0]["domain"] == "scene"
    with pytest.raises(vol.Invalid):
        SLEEP_SCHEMA({"tv": "T", "run": [{"domain": "homeassistant", "service": "stop"}]})


async def test_start_room_off_leaves_the_rooms_own_power_alone(hass, calls):
    _pip(hass)
    hass.states.async_set("switch.theater_power", "off")
    tv = {"name": "Theater", "pipup": "media_player.pip", "power_entity": "switch.theater_power"}
    with patch("custom_components.plex_center.play.ensure_ready", AsyncMock()) as ready:
        await play.start(hass, tv, MOVIE, start_room=False)
        assert not ready.called, "start_room off: the room's power entity is left alone"
        await play.start(hass, tv, MOVIE)
        assert ready.called, "default: the room first"


async def test_play_logs_what_it_does_about_the_room(hass, calls):
    from custom_components.plex_center import eventlog
    _pip(hass)
    hass.states.async_set("switch.theater_power", "off")
    tv = {"name": "Theater", "pipup": "media_player.pip", "power_entity": "switch.theater_power"}
    with patch("custom_components.plex_center.play.ensure_ready", AsyncMock()):
        await play.start(hass, tv, MOVIE)
        await play.start(hass, tv, MOVIE, start_room=False)
        await play.start(hass, {"name": "Den", "pipup": "media_player.pip"}, MOVIE)
    got = [e["message"] for e in list(eventlog.entries(hass))[-3:]]
    assert got[0].startswith("Room: own Room power switch.theater_power is off") and "room ready (" in got[0], got[0]
    assert got[1].startswith("Room: left alone (start_room off)"), got[1]
    assert got[2].startswith("Room: none (no Room power entity, and Easy AV Control isn't set up)"), got[2]


async def test_adb_start_over_looks_for_the_button_again_then_resets_the_position(hass, calls):
    """Right after waking, the page is slow: the Start over tap is tried again; with no button at all, the saved
    position is set to 0 first, so OK (Resume / Watch) plays from the start."""
    cmds, answers = [], []

    async def adb_cmd(call):
        cmds.append(call.data["command"])
        if "uiautomator" in call.data["command"]:
            hass.states.async_set("media_player.adb", "idle", {"adb_response": answers.pop(0) if answers else "none"})
    hass.services.async_register("androidtv", "adb_command", adb_cmd)
    hass.states.async_set("media_player.adb", "idle")
    tv = {"name": "Theater", "adb": "media_player.adb"}
    reset = AsyncMock()
    with patch("custom_components.plex_center.play.asyncio.sleep", AsyncMock()):
        answers[:] = ["none", "none", "tapped"]
        await play.start(hass, tv, {**MOVIE, "offset": 900}, "restart", from_start=reset)
        assert sum("uiautomator" in c for c in cmds) == 3 and not reset.called, "found on the third look: tapped"
        assert not any(c == "input keyevent KEYCODE_DPAD_CENTER" for c in cmds), "no OK after the tap"
        cmds.clear(); answers[:] = []
        await play.start(hass, tv, {**MOVIE, "offset": 900}, "restart", from_start=reset)
        assert sum("uiautomator" in c for c in cmds) == 4 and reset.await_count == 1, "never found: position set to 0"
        assert cmds[-1] == "input keyevent KEYCODE_DPAD_CENTER", "then OK"


async def test_pipup_start_over_without_the_button_resets_a_partly_watched_title(hass, calls):
    _pip(hass)
    hass.data["no_restart"] = True
    reset = AsyncMock()
    await play.start(hass, {"name": "LR", "pipup": "media_player.pip"}, {**MOVIE, "offset": 900}, "restart", from_start=reset)
    assert reset.await_count == 1 and calls[-1][2].get("click") == "action-button-watch", "0 first, then Watch"


async def test_after_the_room_comes_on_pipup_is_waited_for(hass, calls):
    """The room was off: ADB is back before PiPup, but Play waits for PiPup (its Start over finds the button)."""
    hass.states.async_set("media_player.pip", "off", {"click_service": True, "click_packages": ["com.plexapp.android"]})
    hass.states.async_set("media_player.adb", "idle")
    hass.states.async_set("sensor.theater", "off")
    tv = {"name": "Theater", "pipup": "media_player.pip", "adb": "media_player.adb", "status_entity": "sensor.theater"}

    async def ready(_hass, _tv, **_kw):
        hass.states.async_set("sensor.theater", "on")
    slept = []

    async def nap(sec):
        slept.append(sec)
        if len(slept) == 3:
            _pip(hass)   # PiPup is back a moment later
    with patch("custom_components.plex_center.play.ensure_ready", ready), \
            patch("custom_components.plex_center.play.asyncio.sleep", nap):
        assert await play.start(hass, tv, MOVIE, "restart") == "pipup"
    assert calls[-1][1] == "launch_app" and calls[-1][2]["click"] == "action-button-watchFromStart"



class _TV:
    """Plays at `pos`; Fast forward +30, Rewind −15 (a TCL); `lose`: the first N presses are dropped."""

    def __init__(self, pos, lose=0, dead=False):
        self.pos, self.lose, self.dead, self.sent = float(pos), lose, dead, []

    async def adb(self, call):
        for k in call.data["command"].split()[2:]:
            self.sent.append(k)
            if self.dead:
                continue
            if self.lose:
                self.lose -= 1
                continue
            self.pos += 30 if k.endswith("FAST_FORWARD") else -15


async def _seek_kit(hass, tv_fake, **tvset):
    from custom_components.plex_center import eventlog
    hass.services.async_register("androidtv", "adb_command", tv_fake.adb)
    hass.states.async_set("media_player.adb", "idle")
    hass.states.async_set("media_player.plex", "paused", {"media_position": tv_fake.pos, "media_content_id": "42"})
    tv = {"name": "LR", "id": "lr", "adb": "media_player.adb", "plex_client": "media_player.plex", "skip_back": 15, **tvset}

    async def where(h, t, since=0.0):
        return tv_fake.pos, "server"
    return tv, where, eventlog


async def test_checked_seek_lands_and_logs_each_round(hass, calls):
    fake = _TV(1500)
    tv, where, eventlog = await _seek_kit(hass, fake)
    with patch.object(play, "_where", where), patch("custom_components.plex_center.play.asyncio.sleep", AsyncMock()):
        got = await play.seek_checked(hass, tv, 300)
    assert got == 300 and fake.sent == ["KEYCODE_MEDIA_REWIND"] * 80, fake.sent
    e = eventlog.entries(hass)[-1]
    assert e["action"] == "Seek" and e["level"] == "action" and "to 5:00 from 25:00 (server) with ADB, groups of 3" in e["message"], e
    assert "round 1: 80 × Rewind (27 groups) → 5:00" in e["message"] and "landed: at 5:00 (+0 s)" in e["message"], e["message"]


async def test_checked_seek_corrects_dropped_presses(hass, calls):
    fake = _TV(600, lose=2)
    tv, where, eventlog = await _seek_kit(hass, fake)
    with patch.object(play, "_where", where), patch("custom_components.plex_center.play.asyncio.sleep", AsyncMock()):
        got = await play.seek_checked(hass, tv, 900)
    assert got == 900, got
    m = eventlog.entries(hass)[-1]["message"]
    assert "round 1: 10 × Fast forward (4 groups) → 14:00" in m and "round 2: 2 × Fast forward (1 group) → 15:00" in m and "landed" in m, m


async def test_checked_seek_gives_up_when_nothing_moves(hass, calls):
    fake = _TV(600, dead=True)
    tv, where, eventlog = await _seek_kit(hass, fake)
    with patch.object(play, "_where", where), patch("custom_components.plex_center.play.asyncio.sleep", AsyncMock()):
        await play.seek_checked(hass, tv, 900)
    e = eventlog.entries(hass)[-1]
    assert "gave up: two rounds didn't move it" in e["message"] and e["level"] == "error" and len(fake.sent) == 20, (e, len(fake.sent))


async def test_a_newer_seek_cancels_the_running_one(hass, calls):
    fake = _TV(1500)
    tv, where, eventlog = await _seek_kit(hass, fake, seek_group=3)
    real = asyncio.sleep
    started = asyncio.Event()

    async def nap(s):
        started.set()
        await real(0.01)
    with patch.object(play, "_where", where), patch("custom_components.plex_center.play.asyncio.sleep", nap):
        first = hass.async_create_task(play.seek_checked(hass, tv, 300))
        await started.wait()
        second = hass.async_create_task(play.seek_checked(hass, tv, 1200))
        await first
        await second
    msgs = [e["message"] for e in eventlog.entries(hass) if e["action"] == "Seek"]
    assert any("cancelled by a newer seek" in m for m in msgs) and fake.pos == 1200, (msgs, fake.pos)


async def test_control_returns_the_checked_seek(hass, calls):
    from types import SimpleNamespace as NS
    from custom_components.plex_center import services
    fake = _TV(600)
    tv, where, _el = await _seek_kit(hass, fake)
    with patch.object(play, "_where", where), patch("custom_components.plex_center.play.asyncio.sleep", AsyncMock()), \
            patch.object(services, "find_tv", lambda h, name: (NS(), tv)), patch.object(play, "route_for", lambda h, t: "adb"):
        services.async_register(hass)
        r = await hass.services.async_call("plex_center", "control", {"tv": "LR", "action": "seek", "value": 900},
                                           blocking=True, return_response=True)
    assert r["checked"] and r["landed"] == 900 and r["error_s"] == 0 and r["result"] == "landed" and r["via"] == "ADB", r
    assert r["rounds"][0].startswith("round 1: 10 × Fast forward"), r


def test_seek_round_one_direction_and_landed_within_a_step():
    assert play.seek_round(9, 30, 10) == (0, 0), "9 s off with 10 s steps: landed"
    assert play.seek_round(-14, 30, 15) == (0, 0)
    assert play.seek_round(90, 30, 10) == (3, 0)
    assert play.seek_round(20, 30, 10) == (1, 0), "never Fast forward + Rewind together: the next round rewinds"
    assert play.seek_round(-25, 30, 10) == (0, 2) or play.seek_round(-25, 30, 10) == (0, 3)
    assert play.seek_round(-1200, 30, 15) == (0, 80)


async def test_checked_seek_waits_for_late_presses(hass, calls):
    """Plex applies the last presses late: an early read (5:22 of 6:52) would make the next round overshoot. Only
    two reads 2 s apart that agree count."""
    fake = _TV(111)
    tv, _where0, eventlog = await _seek_kit(hass, fake, skip_back=10)
    seen = {"n": 0}

    async def where(h, t, since=0.0):
        fresh = len(fake.sent) != seen["n"]
        seen["n"] = len(fake.sent)
        return (fake.pos - 90 if fresh else fake.pos), "server"   # the first read after presses is behind
    naps = []

    async def nap(s):
        naps.append(s)
    with patch.object(play, "_where", where), patch("custom_components.plex_center.play.asyncio.sleep", nap):
        got = await play.seek_checked(hass, tv, 412)
    assert abs(got - 412) <= 10 and play.SEEK_RESULT["LR"]["result"] == "landed", play.SEEK_RESULT["LR"]
    assert naps.count(2.5) == 1, "the first read waits 2.5 s after the last press"
    m = eventlog.entries(hass)[-1]["message"]
    assert m.count("round ") == 1 and "(not settled)" not in m, m


async def test_position_action_reads_the_server(hass, calls):
    from types import SimpleNamespace as NS
    from custom_components.plex_center import services
    tv = {"name": "LR", "id": "lr", "plex_client": "media_player.plex"}
    hass.states.async_set("media_player.plex", "playing", {"media_position": 100, "media_content_id": "42"})

    class Mk:
        async def server_position(self, t, key):
            return {"pos": 412.34, "state": "playing", "key": key, "at": 0}
    with patch.object(services, "find_tv", lambda h, name: (NS(), tv)), patch.object(play, "_markers_of", lambda h, t: Mk()):
        services.async_register(hass)
        r = await hass.services.async_call("plex_center", "position", {"tv": "LR"}, blocking=True, return_response=True)
    assert r == {"position": 412.3, "state": "playing", "source": "server"}, r
    with patch.object(services, "find_tv", lambda h, name: (NS(), tv)), patch.object(play, "_markers_of", lambda h, t: None):
        r = await hass.services.async_call("plex_center", "position", {"tv": "LR"}, blocking=True, return_response=True)
    assert r["source"] == "player" and r["state"] == "playing" and r["position"] >= 100, r


async def test_trailer_turns_the_room_on_first_like_play(hass, calls):
    """The Theater off: a YouTube trailer turns its Easy AV Control room on with the activity picked, waits for the
    picture, and only then opens YouTube; the whole thing is one entry in Plex Center's log."""
    from custom_components.plex_center import avcontrol, eventlog
    _pip(hass)
    tv = {"name": "Theater", "id": "theater", "pipup": "media_player.pip"}
    order = []

    async def ensure_on(h, t, av, title, activity=None):
        order.append(("room on", activity))
        return True

    async def wait_picture(h, av):
        order.append(("picture",))
        return "picture ready"

    async def back(h, t):
        order.append(("players back",))
    with patch.object(avcontrol, "applies", lambda h, t: {"room": "theater", "name": "Theater"}), \
            patch.object(avcontrol, "ensure_on", ensure_on), patch.object(avcontrol, "wait_picture", wait_picture), \
            patch.object(play, "_players_back", back):
        await play.trailer(hass, tv, url="https://www.youtube.com/watch?v=abcdefghijk", activity="movie", title="Facing El Chapo")
    assert order == [("room on", "movie"), ("players back",), ("picture",)], order
    assert calls[-1][1] == "launch_app", "YouTube after the room"
    e = eventlog.entries(hass)[-1]
    assert "Facing El Chapo (trailer, YouTube)" in e["action"] + e["message"] and "Easy AV Control Theater turned on" in e["message"], e


async def test_slow_title_page_opens_and_presses_again(hass):
    """The TCL's Plex app took more than PiPup's 30 s to show the title page: open it again and press (no Home)."""
    from custom_components.plex_center import eventlog
    calls, fail = [], {"n": 1}

    async def svc(call):
        calls.append((call.service, call.data.get("key") or call.data.get("click")))
        if call.service == "launch_app" and fail["n"]:
            fail["n"] -= 1
            raise HomeAssistantError("launch failed (404): launched, but action-button-watch not found in com.plexapp.android within 30 s")
    for s_ in ("launch_app", "send_key"):
        hass.services.async_register("pipup", s_, svc)
    _pip(hass)
    tv = {"name": "Living Room TV", "pipup": "media_player.pip"}
    item = {"key": "2", "title": "Dune", "link": f"plex://libraries/{SID}/movie/x/2"}
    with patch("asyncio.sleep"), patch.object(play, "wake", AsyncMock(return_value=False)):
        await play.start(hass, tv, item, "play", start_room=False)
    assert calls == [("launch_app", "action-button-watch"), ("launch_app", "action-button-watch")], calls
    assert "the title page was slow" in eventlog.entries(hass)[-1]["message"]
    calls.clear(); fail["n"] = 2
    with patch("asyncio.sleep"), patch.object(play, "wake", AsyncMock(return_value=False)), \
            pytest.raises(HomeAssistantError, match="Watch button didn't show|watch button didn't show"):
        await play.start(hass, tv, item, "play", start_room=False)
    assert ("send_key", "home") not in calls, "never Home: it would close Plex"
