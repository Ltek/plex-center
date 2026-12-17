"""Serves the bundled card so every device checks for a newer copy on each load.

HA's static paths send either no cache headers (browsers and the Companion App's WebView then keep a copy for
as long as they like) or a long max-age. Here: ``Cache-Control: no-cache`` with an ETag, so a device always
asks, and gets a quick 304 when nothing changed. Sent gzipped when the browser accepts it (about 4x smaller); the
gzip copy is made once per version and kept with the file.
"""

from __future__ import annotations

import gzip
import hashlib
from pathlib import Path
import re

from aiohttp import web

from homeassistant.components.http import HomeAssistantView

from .const import CARD_URL, EDITOR_URL

_VERSION_RE = re.compile(rb"^// Version: (v[0-9.]+)", re.M)
_CACHE: dict[str, tuple[float, bytes, str, str]] = {}
_GZ: dict[str, tuple[str, bytes]] = {}   # path → (etag, gzipped body)


def card_file(path: Path) -> tuple[bytes, str, str]:
    """The card's bytes, ETag and version (from its ``// Version:`` line), re-read when the file changes."""
    mtime = path.stat().st_mtime
    hit = _CACHE.get(str(path))
    if hit and hit[0] == mtime:
        return hit[1], hit[2], hit[3]
    body = path.read_bytes()
    m = _VERSION_RE.search(body[:400])
    etag = '"' + hashlib.sha1(body).hexdigest()[:16] + '"'  # noqa: S324 - a cache tag, not security
    version = m.group(1).decode() if m else ""
    _CACHE[str(path)] = (mtime, body, etag, version)
    return body, etag, version


def card_gzip(path: Path) -> tuple[bytes, str]:
    """The card gzipped, and its ETag: compressed once per version (about 40 ms), then kept."""
    body, etag, _ = card_file(path)
    hit = _GZ.get(str(path))
    if hit and hit[0] == etag:
        return hit[1], etag
    gz = gzip.compress(body, 6, mtime=0)
    _GZ[str(path)] = (etag, gz)
    return gz, etag


def wants_gzip(accept: str) -> bool:
    """True when Accept-Encoding allows gzip (and doesn't refuse it with q=0)."""
    for part in (accept or "").lower().split(","):
        name, _, q = part.strip().partition(";")
        if name.strip() in ("gzip", "*"):
            return q.strip().replace(" ", "") not in ("q=0", "q=0.0", "q=0.00", "q=0.000")
    return False


class PlexCardView(HomeAssistantView):
    """GET the card's JavaScript (no login needed, like any Dashboard resource)."""

    url = CARD_URL
    name = "plex_center:card"
    requires_auth = False

    def __init__(self, path: Path) -> None:
        self._path = path

    async def get(self, request: web.Request) -> web.Response:
        hass = request.app["hass"]
        gz = wants_gzip(request.headers.get("Accept-Encoding", ""))
        if gz:
            body, etag = await hass.async_add_executor_job(card_gzip, self._path)
        else:
            body, etag, _ = await hass.async_add_executor_job(card_file, self._path)
        headers = {"Cache-Control": "no-cache", "ETag": etag, "Vary": "Accept-Encoding"}
        if request.headers.get("If-None-Match") == etag:
            return web.Response(status=304, headers=headers)
        if gz:
            headers["Content-Encoding"] = "gzip"
        return web.Response(body=body, content_type="application/javascript", charset="utf-8", headers=headers)


class PlexEditorView(PlexCardView):
    """GET the card's editor, plex-center-editor.js (the card loads it from the same folder when a card is edited)."""

    url = EDITOR_URL
    name = "plex_center:editor"
