"""OGGS Draw the flag, AI guess. The flag board posts a small picture of the painted flag and
the name of the round's country; this asks OpenAI's smallest vision model for its three best
guesses and returns them as ISO 3166-1 alpha-3 codes. The board blends them into its own match.

  POST image=<data:image/png;base64,...> hint=<country name or empty>
       -> { picks: ["GBR", "ISL", "NOR"] } or { error }

What comes in: the painting at 180x120 and the round's country name. Nothing else about the
player. The usage database keeps the time and a keyed hash of the IP address for two days,
for the daily limits only. The answer is capped at a few tokens and filtered to three-letter
codes, so the endpoint can't be used as a general model proxy.
"""

import base64
import hashlib
import hmac
import io
import logging
import re
import sqlite3
import time

import httpx
from PIL import Image

log = logging.getLogger("oggs")

MODEL = "gpt-5.4-nano"
# the board gives up after 3 s and uses its own match, so don't wait longer than that
TIMEOUT = 3.0
MAX_BYTES = 60_000
MAX_SIDE = 360
# per IP and for everyone, per rolling 24 h. About $0.00004 a guess, so the global cap is at
# most ~$0.20 a day.
IP_CAP = 300
GLOBAL_CAP = 5000
DAY = 86400
# the prompt tested in dev/tools/flag_bench.mjs (--gpt --free --hint)
PROMPT = (
    "This is a rough hand-painted national or regional flag, painted from memory with a small palette. "
    "Which flag is it? Give your best three guesses, most likely first. "
    "Reply with only ISO 3166-1 alpha-3 codes, comma-separated."
)
HINT = (
    " Hint: this round's location was in {}, so the player may have painted that flag"
    " or a nearby country's, but not necessarily. Go by the painting."
)
HINT_OK = re.compile(r"^[\w .,'()&-]{1,60}$")


# One client kept open between guesses, so most skip the TLS handshake with OpenAI.
_http = None


def client():
    global _http
    if _http is None:
        _http = httpx.AsyncClient(timeout=TIMEOUT)
    return _http


def open_db(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=5)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("CREATE TABLE IF NOT EXISTS flag_log (t INTEGER NOT NULL, ip TEXT NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS flag_t ON flag_log(t)")
    db.execute("DELETE FROM flag_log WHERE t < ?", (int(time.time()) - 2 * DAY,))
    return db


def reserve(db, ip_key):
    """Counts the guess unless a daily limit is reached, inside one write lock so parallel
    requests can't all slip past. False when over a limit."""
    since = int(time.time()) - DAY
    db.execute("BEGIN IMMEDIATE")
    mine = db.execute("SELECT COUNT(*) FROM flag_log WHERE t > ? AND ip = ?", (since, ip_key)).fetchone()[0]
    everyone = db.execute("SELECT COUNT(*) FROM flag_log WHERE t > ?", (since,)).fetchone()[0]
    if mine >= IP_CAP or everyone >= GLOBAL_CAP:
        db.execute("ROLLBACK")
        return False
    db.execute("INSERT INTO flag_log (t, ip) VALUES (?, ?)", (int(time.time()), ip_key))
    db.execute("COMMIT")
    return True


def png_from(data_url):
    """The PNG's bytes if it's a small enough PNG, else None."""
    head, _, b64 = data_url.partition(",")
    if head != "data:image/png;base64" or len(b64) > MAX_BYTES * 4 // 3 + 4:
        return None
    try:
        raw = base64.b64decode(b64, validate=True)
        with Image.open(io.BytesIO(raw)) as im:
            if im.format != "PNG" or max(im.size) > MAX_SIDE:
                return None
    except (ValueError, OSError):
        return None
    return raw


async def handle(fields, ip, data, config):
    """(status, body)."""
    key = config["OPENAI_API_KEY"]
    raw = png_from(fields.get("image", ""))
    hint = fields.get("hint", "").strip()
    if not key:
        return 503, {"error": "Not set up"}
    if raw is None or (hint and not HINT_OK.match(hint)):
        return 400, {"error": "Bad request"}
    ip_key = hmac.new(key.encode(), ip.encode(), hashlib.sha256).hexdigest()
    if not reserve(open_db(data / "flag.sqlite"), ip_key):
        return 429, {"error": "Limit reached for today"}
    body = {
        "model": MODEL,
        "reasoning": {"effort": "none"},
        "max_output_tokens": 16,
        "input": [{"role": "user", "content": [
            {"type": "input_text", "text": PROMPT + (HINT.format(hint) if hint else "")},
            {"type": "input_image", "image_url": f"data:image/png;base64,{base64.b64encode(raw).decode()}",
             "detail": "low"},
        ]}],
    }
    try:
        r = await client().post("https://api.openai.com/v1/responses", json=body,
                                headers={"Authorization": f"Bearer {key}"})
        j = r.json()
    except (httpx.HTTPError, ValueError) as err:
        log.warning("flag: %s", err)
        return 502, {"error": "No answer"}
    if "error" in j and j["error"]:
        log.warning("flag: %s", j["error"].get("message", j["error"]))
        return 502, {"error": "No answer"}
    text = "".join(c.get("text", "") for o in j.get("output", []) for c in o.get("content") or [])
    return 200, {"picks": re.findall(r"[A-Z]{3}", text.upper())[:3]}
