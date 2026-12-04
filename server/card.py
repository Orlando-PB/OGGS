"""OGGS live stats card: a PNG for the OGGS tile on orlandopb.com/fun. Shows downloads (the
stores' public user counts) and how many are playing now.

Only requests from geoguessr.com count (main.py calls `record`): OGGS 2.0+ calls /ping.php every
two minutes while GeoGuessr is open, and older versions reach this server only for the Minecraft
world and the userscript's boards.

stats.sqlite keeps time, kind and country per request: no IP, client id or user agent. The
country is Cloudflare's CF-IPCountry header. A ping's id is a hash of the IP salted with a salt
for that day, so pings keep one row per network per day; the salts are deleted after SALT_KEEP,
so old ids can't be traced back to a network. Other requests get a random id. "Playing now" is
kept in memory only (salted hash -> last seen) and starts from zero after a restart.

The card is rebuilt at most every REFRESH seconds, after the response; in between the last
PNG is served as is.
"""

import io
import json
import logging
import random
import re
import secrets
import sqlite3
import threading
import time
import uuid
from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path

import httpx
from PIL import Image, ImageDraw, ImageFont

log = logging.getLogger("oggs")

REFRESH = 60
LIVE_WINDOW = 300  # "playing now": seen in the last 5 min (2.0 pings every 2)
STORE_REFRESH = 6 * 3600
SALT_KEEP = 3 * 86400
CHROME_URL = "https://chromewebstore.google.com/detail/oggs-orlandos-geoguessr-s/lbnadihehgfemijnjmabooamfnppkkpa"
FIREFOX_API = "https://addons.mozilla.org/api/v5/addons/addon/oggs/"
EDGE_API = "https://microsoftedge.microsoft.com/addons/getproductdetailsbycrxid/"
FONT_DIR = Path(__file__).parent / "fonts"  # Inter, SIL Open Font License (fonts/Inter-LICENSE.txt)


class Stats:
    def __init__(self, data: Path, edge_id: str = ""):
        self.data, self.edge_id = data, edge_id
        self.png, self.bg = data / "card.png", data / "card-bg.png"
        self.live = {}  # salted ip hash -> last seen
        self.lock = threading.Lock()  # one rebuild at a time
        self.db_lock = threading.Lock()
        self.db = sqlite3.connect(data / "stats.sqlite", isolation_level=None, check_same_thread=False)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, t INTEGER NOT NULL, "
                        "kind TEXT NOT NULL, cc TEXT NOT NULL)")
        self.db.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, t INTEGER NOT NULL)")

    # ---- recording ----

    def record(self, kind, ip, cc):
        now = int(time.time())
        net = sha256((self.day_salt(now) + ip).encode()).hexdigest()
        self.live[net] = now
        event_id = net if kind == "ping" else uuid.uuid4().hex
        cc = cc if re.fullmatch(r"[A-Z]{2}", cc or "") and cc != "XX" else ""
        with self.db_lock:
            self.db.execute("INSERT OR IGNORE INTO events (id, t, kind, cc) VALUES (?, ?, ?, ?)",
                            (event_id, now, kind, cc))

    def day_salt(self, t):
        """The random salt for the day of t, made on first use."""
        k = "salt_" + datetime.fromtimestamp(t, UTC).strftime("%Y-%m-%d")
        salt = self.kv_get(k)
        if salt:
            return salt[0]
        salt = secrets.token_hex(16)
        self.kv_set(k, salt)
        with self.db_lock:
            self.db.execute(r"DELETE FROM kv WHERE k LIKE 'salt\_%' ESCAPE '\' AND t < ?", (t - SALT_KEEP,))
        return salt

    def playing_now(self):
        cutoff = time.time() - LIVE_WINDOW
        for net in [n for n, t in self.live.items() if t <= cutoff]:
            self.live.pop(net, None)
        return len(self.live)

    def kv_get(self, k):
        with self.db_lock:
            return self.db.execute("SELECT v, t FROM kv WHERE k = ?", (k,)).fetchone()

    def kv_set(self, k, v):
        with self.db_lock:
            self.db.execute("INSERT OR REPLACE INTO kv (k, v, t) VALUES (?, ?, ?)", (k, v, int(time.time())))

    # ---- the card ----

    def card(self, part=""):
        """(png bytes, max-age), and whether a rebuild should run after the response. Only the very
        first request, with no card yet, waits for one."""
        if part == "bg":
            if not self.bg.exists():
                self.bg.write_bytes(draw_background())
            return self.bg.read_bytes(), 86400, False
        if not self.png.exists():
            self.rebuild()
        stale = not self.png.exists() or time.time() - self.png.stat().st_mtime >= REFRESH
        return (self.png.read_bytes() if self.png.exists() else b""), 60, stale

    def rebuild(self):
        if not self.lock.acquire(blocking=False):
            return  # someone else is rebuilding; they get the previous card
        try:
            self.refresh_stores()
            users = [int(r[0]) for s in ("chrome", "edge", "firefox") if (r := self.kv_get(f"users_{s}"))]
            tmp = self.png.with_suffix(".tmp")
            tmp.write_bytes(draw_card(sum(users), self.playing_now()))
            tmp.replace(self.png)
        except Exception:
            log.exception("card rebuild")
            if self.png.exists():
                self.png.touch()  # back off for REFRESH instead of retrying on every request
        finally:
            self.lock.release()

    def refresh_stores(self):
        fetchers = {"chrome": chrome_users, "firefox": firefox_users,
                    "edge": lambda: edge_users(self.edge_id)}
        for store, fetch in fetchers.items():
            last = self.kv_get(f"users_{store}")
            if last and time.time() - last[1] < STORE_REFRESH:
                continue
            try:
                n = fetch()
            except (httpx.HTTPError, ValueError):
                n = None
            # keep the last good number if a listing can't be read
            if n is not None or last:
                self.kv_set(f"users_{store}", str(n if n is not None else last[0]))


# ---- store listings ----

HEADERS = {"User-Agent": "Mozilla/5.0 (OGGS stats card)", "Accept-Language": "en"}


def chrome_users():
    html = httpx.get(CHROME_URL, headers=HEADERS, timeout=15, follow_redirects=True).text
    m = re.search(r">\s*([\d,]+)\+?\s+users?\s*<", html)
    return int(m[1].replace(",", "")) if m else None


def firefox_users():
    j = httpx.get(FIREFOX_API, headers=HEADERS, timeout=15).json()
    return int(j["average_daily_users"]) if "average_daily_users" in j else None


def edge_users(edge_id):
    if not edge_id:
        return None
    j = json.loads(httpx.get(EDGE_API + edge_id, headers=HEADERS, timeout=15).text or "{}")
    return int(j["activeInstallCount"]) if "activeInstallCount" in j else None


# ---- drawing ----
# The tile on orlandopb.com/fun shows this full-bleed (object-fit: cover) with the title over
# its bottom third, at anything from about 1.1:1 (desktop) to 1.8:1 (phone). So it's 4:3, and
# the stats sit in the band every crop keeps: 13-87% across, 13-55% down.
# British fields from above (the same patchwork every time) with a cream card on top: label,
# downloads, and a "playing now" pill with a green live dot.
# Drawn at twice the size and scaled down, which smooths the edges.

W, H, K = 1200, 900, 2
INK = (22, 58, 38)
BOLD, REG = str(FONT_DIR / "Inter-Bold.ttf"), str(FONT_DIR / "Inter-Regular.ttf")


def draw_background():
    im = Image.new("RGB", (W * K, H * K))
    draw_fields(ImageDraw.Draw(im), W * K, H * K)
    return _png(im)


def draw_card(downloads, live):
    im = Image.new("RGB", (W * K, H * K))
    d = ImageDraw.Draw(im)
    draw_fields(d, W * K, H * K)
    cx = W // 2 * K
    _rect(d, 0.24 * W * K, 0.10 * H * K, 0.52 * W * K, 0.50 * H * K, 26 * K, (243, 239, 230))

    _spaced(d, _font(BOLD, 24 * K), cx, 0.165 * H * K, "DOWNLOADS", 5 * K, (84, 108, 92))
    n = short(downloads)
    size = 180 * K
    while size > 8 and _font(BOLD, size).getlength(n) > 0.6 * W * K:
        size *= 0.95
    d.text((cx, 0.385 * H * K), n, font=_font(BOLD, size), fill=INK, anchor="ms")

    # the live pill
    bold, reg = _font(BOLD, 26 * K), _font(REG, 26 * K)
    live_s = short(live)
    h, gap = 60 * K, 10 * K
    w = 82 * K + bold.getlength(live_s) + gap + reg.getlength("playing now")
    x, y = cx - w / 2, 0.44 * H * K
    _rect(d, x, y, w, h, h / 2, INK)
    r = 8 * K
    d.ellipse((x + 30 * K - r, y + h / 2 - r, x + 30 * K + r, y + h / 2 + r), fill=(76, 217, 100))
    base = y + h / 2 + 10 * K
    d.text((x + 52 * K, base), live_s, font=bold, fill="white", anchor="ls")
    d.text((x + 52 * K + bold.getlength(live_s) + gap, base), "playing now", font=reg, fill="white", anchor="ls")
    return _png(im)


def draw_fields(d, w, h):
    """A 7x6 grid of fields with jittered corners and hedges between them. Seeded, so the
    patchwork stays the same from one rebuild to the next."""
    rnd = random.Random(7)
    greens = [(118, 156, 92), (96, 128, 86), (140, 170, 100), (196, 186, 110), (128, 150, 80), (160, 180, 120)]
    nx, ny = 7, 6

    def pt(i, j):
        edge = i in (0, nx) or j in (0, ny)
        jx = 0 if edge else rnd.randint(-30, 30) / 100
        jy = 0 if edge else rnd.randint(-30, 30) / 100
        return ((i + jx) * w / nx, (j + jy) * h / ny)

    pts = [[pt(i, j) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            quad = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]]
            d.polygon(quad, fill=rnd.choice(greens), outline=(60, 90, 56), width=9)


def _font(path, px):
    return ImageFont.truetype(path, round(px * 4 / 3))  # sizes are GD points (96 dpi)


def _rect(d, x, y, w, h, r, fill):
    d.rounded_rectangle((x, y, x + w, y + h), radius=r, fill=fill)


def _spaced(d, font, cx, y, text, gap, fill):
    """Centred and letter-spaced, one letter at a time."""
    x = cx - (sum(font.getlength(c) for c in text) + gap * (len(text) - 1)) / 2
    for c in text:
        d.text((x, y), c, font=font, fill=fill, anchor="ls")
        x += font.getlength(c) + gap


def _png(im):
    buf = io.BytesIO()
    im.resize((W, H), Image.LANCZOS).save(buf, "PNG", optimize=True)
    return buf.getvalue()


def short(n):
    if n >= 10000:
        return f"{round(n / 1000)}k"
    return f"{n / 1000:.1f}k" if n >= 1000 else str(n)
