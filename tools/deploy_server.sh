#!/bin/sh
# Deploys oggs.orlandopb.com to the Pi (~/oggs): the FastAPI app in server/ runs in Docker
# (server/compose.yml) and serves these as static files for the userscript, at the same paths:
#   extension/src/scripts/draw-guess/app/   the drawing board
#   extension/src/scripts/flag-guess/app/   the flag board
#   extension/src/scripts/jack-guess/app/   the Guess on Jack board
#   extension/src/scripts/different-map/app/  the Different map board
#   extension/src/scripts/in-country/rows.js  country rows, loaded by the Guess on Jack board
#   extension/src/scripts/lying-signs/      worker.js and vendor/, the sign reader
#   userscript/oggs.user.js                 the userscript's install/update URL
# Only files git tracks (or has staged) are uploaded, as they are on disk: they're copied to a
# temp folder first, so untracked local files never reach the server.
# The first time, seeds ~/oggs/data/config.env from .env.
# Usage: tools/deploy_server.sh   (OGGS_HOST=pi-remote tools/deploy_server.sh away from home)
set -e
host=${OGGS_HOST:-pi}
cd "$(dirname "$0")/.."
root=$(pwd)
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
git ls-files -- server extension/src/scripts extension/icons userscript |
  while read -r f; do [ -e "$f" ] && echo "$f"; done |
  rsync -a --files-from=- ./ "$stage/repo/"

# the web root, laid out as the userscript asks for it
pub="$stage/public"
s="$stage/repo/extension/src/scripts"
mkdir -p "$pub/src/scripts/in-country" "$pub/src/scripts/lying-signs" "$pub/icons"
cp -R "$stage/repo/server/public/." "$pub/"
for a in draw-guess flag-guess jack-guess different-map; do mkdir -p "$pub/src/scripts/$a" && cp -R "$s/$a/app" "$pub/src/scripts/$a/"; done
cp "$s/in-country/rows.js" "$pub/src/scripts/in-country/"
cp -R "$s/lying-signs/worker.js" "$s/lying-signs/vendor" "$pub/src/scripts/lying-signs/"
cp "$stage/repo/userscript/oggs.user.js" "$stage/repo/extension/icons/icon-128.png" "$pub/"
cp "$stage/repo/extension/icons/icon-128.png" "$pub/icons/"  # 2.1 userscripts' panel header icon (ggs.extBase + 'icons/')
find "$stage" -name .DS_Store -delete

ssh "$host" 'mkdir -p ~/oggs/data && chmod 700 ~/oggs/data'
rsync -az --delete --exclude public "$stage/repo/server/" "$host:oggs/server/"
rsync -az --delete "$pub/" "$host:oggs/public/"
if ! ssh "$host" 'test -f ~/oggs/data/config.env'; then
  grep -E '^(OPENAI_API_KEY|GEMINI_API_KEY|HQ_CODE|EDGE_ID)=' "$root/.env" |
    ssh "$host" 'umask 077 && cat > ~/oggs/data/config.env'
  echo "seeded ~/oggs/data/config.env from .env"
fi
ssh "$host" 'cd ~/oggs/server && docker compose up -d --build --remove-orphans && docker image prune -f >/dev/null'
ssh "$host" 'for i in $(seq 1 20); do curl -fsS -o /dev/null http://127.0.0.1:8090/healthz && break; sleep 1; done
  curl -sS -o /dev/null -w "healthz %{http_code}\n" http://127.0.0.1:8090/healthz'
echo "deployed to $host:~/oggs"
