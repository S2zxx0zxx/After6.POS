#!/bin/sh
set -eu
: "${DATABASE_URL:?Configure the isolated managed PostgreSQL connection}"
: "${JWT_SECRET:?Configure a persistent JWT secret}"
: "${SETUP_TOKEN:?Configure a private owner setup token}"
if [ "${#JWT_SECRET}" -lt 32 ] || [ "${#SETUP_TOKEN}" -lt 16 ]; then
  echo "Release secrets do not meet minimum lengths." >&2; exit 2
fi
export COOKIE_SECURE=true ALLOW_PUBLIC_SIGNUP=false DEMO_MODE=false
export UPLOADS_DIR=/data/uploads
export CORS_ORIGIN="${POS_PUBLIC_ORIGIN:-${RENDER_EXTERNAL_URL:-}}"
case "${CORS_ORIGIN}" in https://*) ;; *) echo "Set the public HTTPS POS origin." >&2; exit 2;; esac
export PUBLIC_BASE_URL="$CORS_ORIGIN"
cd /api/apps/backend
./node_modules/.bin/prisma migrate deploy
PORT=4000 node dist/src/main.js &
api=$!
PORT=3000 HOSTNAME=127.0.0.1 node /web/apps/web/server.js &
web=$!
nginx -c /etc/nginx/after6.conf -g 'daemon off;' &
proxy=$!
cleanup() { kill "$api" "$web" "$proxy" 2>/dev/null || true; wait 2>/dev/null || true; }
trap 'cleanup; exit 0' INT TERM
while kill -0 "$api" 2>/dev/null && kill -0 "$web" 2>/dev/null && kill -0 "$proxy" 2>/dev/null; do sleep 2; done
echo "A required process exited." >&2
cleanup
exit 1
