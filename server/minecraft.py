"""OGGS Minecraft world. The page names a Street View panorama. This fetches its tiles from
Google, stitches them into one picture, sends that to OpenAI's image edit API (normal) or
Google's Gemini API (hq) with the key it holds, and returns the redrawn picture.

  GET  ?caps=1&client=<id>&code=<code>
       -> { normal, hq, codeOk, log: { normal: [ms timestamps], hq: [...] },
            paused: { normal: ms timestamp or 0, hq: ... } }
  POST pano=<panorama id> worldWidth=<px> tileWidth=<px> mode=normal|hq
       style=minecraft client=<id> code=<code>
       -> { image: "data:image/jpeg;base64,...", usage, ms, log } or { error, code?, until? }
       code 'credit': the API account for that mode is out of credit (PAUSE) or rate limited
       (RATE_PAUSE), so it is paused and the page stops asking until `until` (ms).

What comes in: a panorama id (public, the same string Google's own tile URLs carry), the
panorama's size, the mode, a random per-install client id and an optional code. No account
details, no cookies, no location beyond what the panorama itself shows. What goes out: the
generated JPEG plus the day's usage for that client id. The usage database keeps the time,
client id, IP address, mode, and the API's error if it failed, for two days, for the daily
limits only. Wrong codes are kept the same way (time, and hashes of the IP and of the code)
so the code can't be guessed by trying many.

Limits are per client id over a rolling 24 h, in the same shape as the page's own log so the
two can be merged. Per-IP and global daily caps sit behind that, so fresh client ids can't run
up the bill.
"""

import asyncio
import base64
import hashlib
import hmac
import io
import logging
import math
import re
import sqlite3
import time

import httpx
from PIL import Image

log = logging.getLogger("oggs")

# Normal: OpenAI flare at low with a 1024 px input (the fewest input tokens it charges), about
# $0.009 a round in ~13 s. HQ: Gemini Nano Banana 2.1 at 2K, about $0.055 in ~23 s. Gemini has
# no 2:1 shape, so the panorama goes in squashed to 16:9 (`input_height`) and the 2752x1536
# result is stretched back to 3072x1536.
MODES = {
    "normal": {"api": "openai", "model": "gpt-image-2.5-flare", "quality": "low",
               "size": "2048x1024", "input": 1024},
    "hq": {"api": "gemini", "model": "gemini-nano-banana-2.1", "size": "2K", "aspect": "16:9",
           "input": 1024, "input_height": 576},
}
# per client, per rolling 24 h
CAPS = {"normal": 10, "hq": 2}
# With the code the limit is a spend instead: CODE_BUDGET a day per client at these rough
# per-round costs (USD), under a ceiling per mode so a bad estimate can't run away.
COST = {"normal": 0.009, "hq": 0.055}
CODE_BUDGET = 1.5
CODE_CAPS = {"normal": 100, "hq": 15}
# per IP address
IP_CAPS = {"normal": 30, "hq": 6}
# everyone together
GLOBAL_CAPS = {"normal": 150, "hq": 20}
DAY = 86400
# after the API says the account is out of credit, or only over its rate limit
PAUSE = 900
RATE_PAUSE = 60
# different wrong codes an IP address may try per rolling 24 h; after that every code is wrong
CODE_TRIES = 10
NO_CREDIT = "Can't be used right now, try again later"
# tile zoom to stitch: 2048x1024 on Gen 4, a bit less on older coverage
ZOOM = 2
MAX_TILES = 64
TILE_HOSTS = [
    "https://streetviewpixels-pa.googleapis.com/v1/tile"
    "?cb_client=apiv3&nbt=1&fover=2&panoid={pano}&x={x}&y={y}&zoom={zoom}",
    "https://cbk0.google.com/cbk?output=tile&panoid={pano}&x={x}&y={y}&zoom={zoom}",
]
PROMPT = (
    "Redraw this equirectangular 360° panorama as an in-game screenshot from Minecraft. "
    "Everything is built from whole blocks on one strict cubic grid, all the same size, with clean hard "
    "edges; the only exceptions are stairs, slabs, fences, doors, trapdoors and glass panes. No curves, no "
    "slopes, no tilted or half-merged blocks, and nothing at a finer scale than one block. Use the default "
    "16x16 pixel textures exactly as they look in the game: sharp pixels, no blur, no smoothing, no "
    "painterly detail; block faces are flat with the normal Minecraft lighting. Feel free to use blocks "
    "from the newer updates and the level of detail and style of really impressive builds; it does not "
    "need to look bare-bones or like old Minecraft. Keep the same layout and camera, still equirectangular "
    "edge to edge. Simplify the scene where needed so every block reads clearly."
)


class Fail(Exception):
    """A request that ends in an error response: { error, code?, ...extra } with `status`."""

    def __init__(self, status, msg, code=None, **extra):
        super().__init__(msg)
        self.status, self.msg = status, msg
        self.body = {"error": msg, **({"code": code} if code else {}), **extra}


# ---- usage database ----


def open_db(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=30)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("CREATE TABLE IF NOT EXISTS usage_log (t INTEGER NOT NULL, client TEXT NOT NULL, "
               "ip TEXT NOT NULL, mode TEXT NOT NULL, ok INTEGER NOT NULL DEFAULT 1, err TEXT)")
    db.execute("CREATE INDEX IF NOT EXISTS usage_t ON usage_log(t)")
    db.execute("CREATE TABLE IF NOT EXISTS code_fails (t INTEGER NOT NULL, ip TEXT NOT NULL, code TEXT NOT NULL)")
    old = int(time.time()) - 2 * DAY
    db.execute("DELETE FROM usage_log WHERE t < ?", (old,))
    db.execute("DELETE FROM code_fails WHERE t < ?", (old,))
    return db


def check_code(db, code, real, ip):
    """Right code, unless this IP has already tried CODE_TRIES different wrong ones today. A wrong
    one is remembered so repeating the same one, e.g. a saved typo, counts once. Both the IP and
    the wrong code are kept only as a hash keyed with the real code, so the table alone gives
    neither away."""
    if not code or not real:
        return False
    key = real.encode()
    ip_key = hmac.new(key, ip.encode(), hashlib.sha256).hexdigest()
    tried = db.execute("SELECT COUNT(DISTINCT code) FROM code_fails WHERE ip = ? AND t > ?",
                       (ip_key, int(time.time()) - DAY)).fetchone()[0]
    if tried >= CODE_TRIES:
        return False
    if hmac.compare_digest(real, code):
        return True
    db.execute("INSERT INTO code_fails (t, ip, code) VALUES (?, ?, ?)",
               (int(time.time()), ip_key, hmac.new(key, code.encode(), hashlib.sha256).hexdigest()))
    return False


def log_for(db, client):
    out = {"normal": [], "hq": []}
    rows = db.execute("SELECT t, mode FROM usage_log WHERE client = ? AND ok = 1 AND t > ? ORDER BY t",
                      (client, int(time.time()) - DAY))
    for t, mode in rows:
        out.setdefault(mode, []).append(t * 1000)  # ms, like Date.now()
    return out


def count_where(db, where, args):
    q = f"SELECT COUNT(*) FROM usage_log WHERE ok = 1 AND t > ? AND {where}"
    return db.execute(q, (int(time.time()) - DAY, *args)).fetchone()[0]


def caps_for(db, client, code_ok):
    """(rounds used today per mode, cap per mode). The page works out what's left as cap minus its
    count. So with the code, each mode's cap is "used so far plus what the remaining budget
    buys", never above the ceiling."""
    used = {m: count_where(db, "client = ? AND mode = ?", (client, m)) for m in MODES}
    spent = sum(used[m] * COST[m] for m in MODES)
    caps = {}
    for m in MODES:
        affordable = math.floor(max(0, CODE_BUDGET - spent) / COST[m])
        caps[m] = min(CODE_CAPS[m], used[m] + affordable) if code_ok else CAPS[m]
    return used, caps


def over_limit(db, client, ip, mode, code_ok):
    """(status, message) for the first daily limit this round would go over, or None."""
    used, caps = caps_for(db, client, code_ok)
    if used[mode] >= caps[mode]:
        return 429, "Limit reached for today"
    if count_where(db, "ip = ? AND mode = ?", (ip, mode)) >= IP_CAPS[mode]:
        return 429, "Limit reached for today"
    if count_where(db, "mode = ?", (mode,)) >= GLOBAL_CAPS[mode]:
        return 503, "Fully booked today, try again tomorrow"
    return None


def reserve(db, client, ip, mode, code_ok):
    """Checks the limits and counts the round, all inside one SQLite write lock, so parallel
    requests can't all get past the limits. Returns its row id."""
    db.execute("BEGIN IMMEDIATE")
    full = over_limit(db, client, ip, mode, code_ok)
    if full:
        db.execute("ROLLBACK")
        raise Fail(*full)
    cur = db.execute("INSERT INTO usage_log (t, client, ip, mode) VALUES (?, ?, ?, ?)",
                     (int(time.time()), client, ip, mode))
    db.execute("COMMIT")
    return cur.lastrowid


def mark_failed(db, row_id, err):
    db.execute("UPDATE usage_log SET ok = 0, err = ? WHERE rowid = ? AND ok = 1", (err[:300], row_id))


# A mode whose API account ran dry (or hit its rate limit) stays off until this time (s), without
# stitching or calling it.
def paused_until(data, mode):
    try:
        until = int((data / f"paused-{mode}").read_text())
    except (OSError, ValueError):
        return 0
    return until if until > time.time() else 0


# ---- the request ----


async def handle(method, fields, ip, data, config):
    """Returns (status, JSON body) for one request to /minecraft.php."""
    try:
        return await _handle(method, fields, ip, data, config)
    except Fail as e:
        return e.status, e.body


async def _handle(method, fields, ip, data, config):
    if not config.get("OPENAI_API_KEY") or not config.get("GEMINI_API_KEY"):
        raise Fail(500, "Server not set up")
    client = re.sub(r"[^A-Za-z0-9_-]", "", fields.get("client", ""))
    if not 8 <= len(client) <= 64:
        raise Fail(400, "Bad client id")
    db = open_db(data / "usage.sqlite")
    try:
        code_ok = check_code(db, fields.get("code", "").strip(), config.get("HQ_CODE", ""), ip)
        if "caps" in fields or method != "POST":
            paused = {m: paused_until(data, m) * 1000 for m in MODES}
            body = {**caps_for(db, client, code_ok)[1], "codeOk": code_ok,
                    "log": log_for(db, client), "paused": paused}
            return 200, body
        return 200, await generate(db, fields, client, ip, code_ok, data, config)
    finally:
        db.close()


async def generate(db, fields, client, ip, code_ok, data, config):
    mode = fields.get("mode", "normal")
    if mode not in MODES:
        raise Fail(400, "Unknown mode")
    if fields.get("style", "minecraft") != "minecraft":
        raise Fail(400, "Unknown style")
    pano = fields.get("pano", "")
    if not re.fullmatch(r"[A-Za-z0-9_=-]{8,128}", pano):
        raise Fail(400, "Bad panorama id")
    world_w, tile_w = _int(fields.get("worldWidth")), _int(fields.get("tileWidth"))
    if not (128 <= tile_w <= 2048 and tile_w <= world_w <= 65536):
        raise Fail(400, "Bad panorama size")
    until = paused_until(data, mode)
    if until:
        raise Fail(503, NO_CREDIT, "credit", until=until * 1000)

    # The round is counted before anything slow and marked failed (so not counted) if anything
    # after this goes wrong.
    row_id = reserve(db, client, ip, mode, code_ok)
    t0 = time.monotonic()
    m = MODES[mode]
    try:
        async with httpx.AsyncClient(timeout=280, follow_redirects=True) as http:
            jpeg = await stitch(http, pano, world_w, tile_w, m["input"], m.get("input_height", 0))
            via = via_gemini if m["api"] == "gemini" else via_openai
            key = config["GEMINI_API_KEY" if m["api"] == "gemini" else "OPENAI_API_KEY"]
            b64, usage, err, pause = await via(http, m, jpeg, key)
    except Fail as e:
        mark_failed(db, row_id, e.msg)
        raise
    except BaseException as e:  # includes a cancelled request
        mark_failed(db, row_id, f"stopped before the picture was made: {e!r}")
        raise
    if not b64:
        # the reason stays in the log for the owner; the player only sees "not available"
        mark_failed(db, row_id, err)
        log.warning("minecraft: %s", err)
        if pause:
            until = int(time.time()) + pause
            (data / f"paused-{mode}").write_text(str(until))
            raise Fail(503, NO_CREDIT, "credit", until=until * 1000)
        raise Fail(502, "Not available right now, try again later")
    return {"image": "data:image/jpeg;base64," + b64, "usage": usage,
            "ms": round((time.monotonic() - t0) * 1000), "log": log_for(db, client)}


def _int(v):
    try:
        return int(v or 0)
    except ValueError:
        return 0


# ---- image APIs ----
# Each returns (base64 JPEG or None, the API's usage report, error text, seconds to pause).
# Out of credit (402, OpenAI's billing codes, Gemini's used-up quota) pauses the mode for
# PAUSE; a plain rate limit (any other 429) only for RATE_PAUSE. Gemini's error.code is the
# HTTP status as a number and its reason is in error.status.


def pause_for(status, j):
    e = j.get("error") if isinstance(j, dict) and isinstance(j.get("error"), dict) else {}
    code = str(e.get("code") or e.get("type") or "")
    billing = code in ("insufficient_quota", "billing_hard_limit_reached") or (
        e.get("status") == "RESOURCE_EXHAUSTED"
        and re.search(r"billing|current quota|per ?day", str(e.get("message", "")), re.I))
    if status == 402 or billing:
        return PAUSE
    return RATE_PAUSE if status == 429 else 0


def _json(r):
    try:
        return r.json()
    except ValueError:
        return {}


def _error(j, fallback):
    e = j.get("error") if isinstance(j, dict) else None
    return (e.get("message") if isinstance(e, dict) else None) or fallback


async def via_openai(http, m, jpeg, key):
    try:
        r = await http.post(
            "https://api.openai.com/v1/images/edits",
            headers={"Authorization": f"Bearer {key}"},
            data={"model": m["model"], "prompt": PROMPT, "size": m["size"], "quality": m["quality"],
                  "n": "1", "output_format": "jpeg"},
            files={"image": ("pano.jpg", jpeg, "image/jpeg")},
        )
    except httpx.HTTPError as e:
        return None, None, f"OpenAI: {e!r}", 0
    j = _json(r)
    b64 = (j.get("data") or [{}])[0].get("b64_json") if r.status_code == 200 else None
    err = _error(j, f"OpenAI HTTP {r.status_code}")
    return b64, j.get("usage"), err, 0 if b64 else pause_for(r.status_code, j)


async def via_gemini(http, m, jpeg, key):
    """Gemini answers at 16:9. The picture is stretched back to 2:1 here, so the page gets the
    same shape from both APIs."""
    req = {
        "contents": [{"parts": [
            {"text": PROMPT},
            {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(jpeg).decode()}},
        ]}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {"aspectRatio": m["aspect"], "imageSize": m["size"]},
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{m['model']}:generateContent"
    try:
        r = await http.post(url, headers={"x-goog-api-key": key}, json=req)
    except httpx.HTTPError as e:
        return None, None, f"Gemini: {e!r}", 0
    j = _json(r)
    cand = (j.get("candidates") or [{}])[0]
    parts = (cand.get("content") or {}).get("parts") or []
    data = next((p["inlineData"]["data"] for p in parts if p.get("inlineData", {}).get("data")), None)
    if r.status_code != 200 or not data:
        why = cand.get("finishReason") or f"HTTP {r.status_code}"
        return None, None, _error(j, f"Gemini gave no image ({why})"), pause_for(r.status_code, j)
    try:
        out = await asyncio.to_thread(_stretch_to_2_1, base64.b64decode(data))
    except OSError:
        return None, None, "Gemini image would not decode", 0
    return base64.b64encode(out).decode(), j.get("usageMetadata"), "", 0


def _stretch_to_2_1(raw):
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    img = img.resize((2 * img.height, img.height), Image.BICUBIC)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=90)
    return buf.getvalue()


# ---- stitching ----


async def stitch(http, pano, world_w, tile_w, input_w, input_h=0):
    """Fetches every tile of the panorama at ZOOM and lays them out on one canvas, shrunk to
    input_w x input_h (else half the width). Returns JPEG bytes."""
    zmax = math.ceil(math.log2(world_w / tile_w))
    zoom = min(ZOOM, zmax)
    w = math.ceil(world_w / 2 ** (zmax - zoom))
    h = math.ceil(w / 2)
    cols, rows = math.ceil(w / tile_w), math.ceil(h / tile_w)
    if cols * rows > MAX_TILES:
        raise Fail(400, "Panorama too large")
    tiles = await fetch_tiles(http, pano, zoom, cols, rows)
    return await asyncio.to_thread(_compose, tiles, tile_w, w, h, input_w, input_h or input_w // 2)


def _compose(tiles, tile_w, w, h, input_w, input_h):
    canvas = Image.new("RGB", (w, h))
    for (x, y), raw in tiles.items():
        try:
            canvas.paste(Image.open(io.BytesIO(raw)).convert("RGB"), (x * tile_w, y * tile_w))
        except OSError:
            raise Fail(502, "Bad tile from Street View") from None
    if w > input_w or h != input_h:
        canvas = canvas.resize((input_w, input_h), Image.BICUBIC)
    buf = io.BytesIO()
    canvas.save(buf, "JPEG", quality=90)
    return buf.getvalue()


async def fetch_tiles(http, pano, zoom, cols, rows):
    """All tiles in parallel. A tile the first host won't give is retried on the next."""
    want = [(x, y) for y in range(rows) for x in range(cols)]
    got = {}

    async def one(host, xy):
        try:
            r = await http.get(host.format(pano=pano, x=xy[0], y=xy[1], zoom=zoom), timeout=20)
        except httpx.HTTPError:
            return xy, None
        return xy, r.content if r.status_code == 200 and r.content else None

    for host in TILE_HOSTS:
        if not want:
            break
        results = await asyncio.gather(*(one(host, xy) for xy in want))
        got.update({xy: raw for xy, raw in results if raw})
        want = [xy for xy, raw in results if not raw]
    if want:
        raise Fail(502, "Couldn't fetch this panorama")
    return got
