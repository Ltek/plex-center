"""Automations that react to the TVs: their players (PiPup, ADB, Android TV Remote, Cast, Plex) or the other
entities of their devices, Harmony, or Plex Center's own events. Shown in the card's Automations panel, so a scene
that already follows the SHIELD or a Harmony activity is easy to find (and not set up twice)."""

from __future__ import annotations

import json
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from .const import TV_ADB, TV_CAST, TV_ID, TV_NAME, TV_PIPUP, TV_PLEX, TV_REMOTE

PLAYER_KEYS = (TV_PIPUP, TV_ADB, TV_REMOTE, TV_CAST, TV_PLEX)
LIGHT_HINTS = ('"light.', "light.turn", '"scene.', "scene.turn_on", "hue", "wled", "lifx")


def _tv_entities(hass: HomeAssistant, tv: dict[str, Any]) -> set[str]:
    """The TV's players and every entity on their devices (the Android TV Remote's remote.*, the ADB's sensors)."""
    reg = er.async_get(hass)
    ents = {e for e in (tv.get(k) for k in PLAYER_KEYS) if e}
    for e in list(ents):
        ent = reg.async_get(e)
        if ent and ent.device_id:
            ents |= {x.entity_id for x in er.async_entries_for_device(reg, ent.device_id)}
    return ents


def _automations(hass: HomeAssistant) -> list[Any]:
    comp = hass.data.get("automation")
    return list(getattr(comp, "entities", None) or [])


def related(hass: HomeAssistant, tvs: list[dict[str, Any]]) -> dict[str, Any]:
    """{tvs: {tv id: [automation]}, other: [automation]}; automation = {entity_id, name, id, why: [...], lights}."""
    reg = er.async_get(hass)
    harmony = {e.entity_id for e in reg.entities.values() if e.platform == "harmony"}
    per_tv = {tv[TV_ID]: _tv_entities(hass, tv) for tv in tvs}
    out: dict[str, Any] = {"tvs": {tv[TV_ID]: [] for tv in tvs}, "other": [], "names": {tv[TV_ID]: tv.get(TV_NAME) for tv in tvs}}
    for a in _automations(hass):
        cfg = getattr(a, "raw_config", None) or {}
        trig = json.dumps(cfg.get("triggers") or cfg.get("trigger") or [], default=str)
        acts = json.dumps(cfg.get("actions") or cfg.get("action") or [], default=str).lower()
        row = {"entity_id": a.entity_id, "name": getattr(a, "name", None) or cfg.get("alias") or a.entity_id,
               "id": cfg.get("id"), "lights": any(h in acts for h in LIGHT_HINTS)}
        hit = False
        for tid, ents in per_tv.items():
            why = sorted(e for e in ents if f'"{e}"' in trig)
            if why:
                out["tvs"][tid].append({**row, "why": why})
                hit = True
        why = sorted(e for e in harmony if f'"{e}"' in trig)
        if "plex_center_" in trig:
            why.append("Plex Center's events")
        if why and not hit:
            out["other"].append({**row, "why": why})
    return out
