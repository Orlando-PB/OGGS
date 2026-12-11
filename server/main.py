"""oggs.orlandopb.com: the OGGS server, on the Pi behind the Cloudflare tunnel.

  /minecraft.php   the Minecraft world (minecraft.py)
  /flag.php        Draw the flag's AI guess (flag.py)
  /ping.php        the empty heartbeat behind "playing now"
  /card.php        the live stats card (card.py)
  everything else  static files in PUBLIC for the userscript: boards, sign reader, the
                   userscript itself (tools/deploy_server.sh puts them there)

The .php paths stay because every installed copy of OGGS calls them.
Settings come from the environment (DATA/config.env): OPENAI_API_KEY, GEMINI_API_KEY, HQ_CODE,
EDGE_ID. The usage and stats databases live in DATA.
"""

import logging
import mimetypes
import os
from pathlib import Path
from urllib.parse import parse_qsl

from fastapi import BackgroundTasks, FastAPI, Request
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles

import flag
import minecraft
from card import Stats

logging.basicConfig(level=logging.INFO)
DATA = Path(os.environ.get("OGGS_DATA", "/data"))
PUBLIC = Path(os.environ.get("OGGS_PUBLIC", "/srv/public"))
CONFIG = {k: os.environ.get(k, "") for k in ("OPENAI_API_KEY", "GEMINI_API_KEY", "HQ_CODE", "EDGE_ID")}
GEOGUESSR = "https://www.geoguessr.com/"

for ext, mime in {".wasm": "application/wasm", ".mjs": "text/javascript",
                  ".onnx": "application/octet-stream", ".bin": "application/octet-stream"}.items():
    mimetypes.add_type(mime, ext)

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
stats = Stats(DATA, CONFIG["EDGE_ID"])


def client_ip(request):
    return request.headers.get("cf-connecting-ip") or request.client.host


def from_geoguessr(request):
    return request.headers.get("referer", "").startswith(GEOGUESSR)


def count(request, kind):
    if from_geoguessr(request):
        stats.record(kind, client_ip(request), request.headers.get("cf-ipcountry", ""))


@app.middleware("http")
async def headers(request: Request, call_next):
    """Everything is fetched from geoguessr.com, so every answer allows any origin. Always sent,
    not only when asked, because Cloudflare caches one copy for every caller."""
    if request.method == "OPTIONS":
        response = Response(status_code=204)
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    else:
        response = await call_next(request)
    response.headers["Access-Control-Allow-Origin"] = "*"
    path = request.url.path
    if response.status_code in (200, 304) and not path.endswith(".php"):
        # the boards and the sign reader are big and change rarely; the userscript is its own
        # update URL, so it's always checked
        response.headers["Cache-Control"] = "no-cache" if path.endswith(".user.js") else "public, max-age=86400"
        if path.endswith("/app/index.html"):
            count(request, "board")
        elif path.endswith("/lying-signs/worker.js"):
            count(request, "signs")
    return response


@app.api_route("/minecraft.php", methods=["GET", "POST"])
async def minecraft_world(request: Request):
    fields = dict(request.query_params)
    if request.method == "POST":
        fields.update(parse_qsl((await request.body()).decode(errors="replace")))
    status, body = await minecraft.handle(request.method, fields, client_ip(request), DATA, CONFIG)
    if status == 200:
        count(request, "world" if "image" in body else "caps")
    return JSONResponse(body, status_code=status)


@app.post("/flag.php")
async def flag_guess(request: Request):
    fields = dict(parse_qsl((await request.body()).decode(errors="replace")))
    status, body = await flag.handle(fields, client_ip(request), DATA, CONFIG)
    return JSONResponse(body, status_code=status, headers={"Cache-Control": "no-store"})


@app.get("/ping.php")
def ping(request: Request):
    """Heartbeat from OGGS 2.0+: sent every couple of minutes while geoguessr.com is open and
    visible, with nothing in it."""
    count(request, "ping")
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


@app.get("/card.php")
def card(background: BackgroundTasks, part: str = ""):
    """The last card goes out straight away and a stale one is rebuilt after the response, so a
    visitor never waits on the rebuild (store listings). ?part=bg is just the fields, drawn once:
    the tile shows it at once and the stats card fades in over it."""
    png, max_age, stale = stats.card(part)
    if stale:
        background.add_task(stats.rebuild)
    return Response(png, media_type="image/png", headers={"Cache-Control": f"public, max-age={max_age}"})


@app.get("/healthz")
def healthz():
    return {"ok": True}


app.mount("/", StaticFiles(directory=PUBLIC, html=True), name="public")
