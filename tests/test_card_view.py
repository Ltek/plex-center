"""The bundled card is served with no-cache + ETag, and its version is reported."""

from pathlib import Path

import gzip

from custom_components.plex_center.card_view import card_file, card_gzip, wants_gzip

JS = Path(__file__).parent.parent / "custom_components" / "plex_center" / "frontend" / "plex-center-card.js"


def test_card_file_version_and_etag():
    body, etag, version = card_file(JS)
    assert body.startswith(b"/") and etag.startswith('"') and version.startswith("v20")
    assert card_file(JS)[1] == etag


async def test_card_view_no_cache_and_304(hass, hass_client_no_auth):
    from homeassistant.setup import async_setup_component

    from custom_components.plex_center.card_view import PlexCardView

    assert await async_setup_component(hass, "http", {})
    hass.http.register_view(PlexCardView(JS))
    client = await hass_client_no_auth()
    r = await client.get("/plex_center/plex-center-card.js?v=x")
    assert r.status == 200 and r.headers["Cache-Control"] == "no-cache" and "javascript" in r.headers["Content-Type"]
    r2 = await client.get("/plex_center/plex-center-card.js", headers={"If-None-Match": r.headers["ETag"]})
    assert r2.status == 304


def test_gzip_copy_and_accept_encoding():
    gz, etag = card_gzip(JS)
    assert gzip.decompress(gz) == card_file(JS)[0] and etag == card_file(JS)[1] and len(gz) * 3 < len(card_file(JS)[0])
    assert card_gzip(JS)[0] is gz, "made once per version"
    assert wants_gzip("gzip, deflate, br") and wants_gzip("br;q=1.0, gzip;q=0.8") and wants_gzip("*")
    assert not wants_gzip("") and not wants_gzip("identity") and not wants_gzip("gzip;q=0") and not wants_gzip("br")


async def test_card_view_gzip(hass, hass_client_no_auth):
    from homeassistant.setup import async_setup_component

    from custom_components.plex_center.card_view import PlexCardView

    assert await async_setup_component(hass, "http", {})
    hass.http.register_view(PlexCardView(JS))
    client = await hass_client_no_auth()
    r = await client.get("/plex_center/plex-center-card.js", headers={"Accept-Encoding": "gzip"})
    assert r.status == 200 and r.headers.get("Content-Encoding") == "gzip" and r.headers["Vary"] == "Accept-Encoding"
    assert (await r.read()) == card_file(JS)[0], "the client unpacks it to the same card"
    r2 = await client.get("/plex_center/plex-center-card.js", headers={"Accept-Encoding": "identity"}, auto_decompress=False)
    assert "Content-Encoding" not in r2.headers and len(await r2.read()) == len(card_file(JS)[0])
    r3 = await client.get("/plex_center/plex-center-card.js", headers={"Accept-Encoding": "gzip", "If-None-Match": r.headers["ETag"]})
    assert r3.status == 304


async def test_editor_view(hass, hass_client_no_auth):
    """The editor is served next to the card, the same way (no-cache, ETag, gzip)."""
    from homeassistant.setup import async_setup_component

    from custom_components.plex_center.card_view import PlexEditorView

    ed = JS.with_name("plex-center-editor.js")
    assert await async_setup_component(hass, "http", {})
    hass.http.register_view(PlexEditorView(ed))
    client = await hass_client_no_auth()
    r = await client.get("/plex_center/plex-center-editor.js?v=x", headers={"Accept-Encoding": "gzip"})
    assert r.status == 200 and r.headers["Cache-Control"] == "no-cache" and r.headers.get("Content-Encoding") == "gzip"
    assert (await r.read()) == ed.read_bytes()
    assert card_file(ed)[2] == card_file(JS)[2], "the editor is the same build as the card"
