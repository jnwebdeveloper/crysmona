#!/usr/bin/env bash
# Deploys the release archive made by `npm run package` (release/crysmona.tgz).
#
#   Upload:  scp release/crysmona.tgz root@VPS_IP:/var/www/apps/crysmona/website/crysmona.tgz
#   Deploy:  /var/www/apps/crysmona/website/deploy.sh
#
# Needs on the VPS: Node 22, PM2, and /var/www/apps/crysmona/website/shared/.env.
# Each deploy unpacks into releases/<time>, links shared/.env, installs packages,
# points "current" at it and starts or reloads the API (PM2: crysmona-api, port
# from API_PORT). If the API doesn't answer, it switches back to the previous
# release. Nginx serves current/dist and forwards /api/ to the API.
set -euo pipefail

APP_DIR=/var/www/apps/crysmona/website
ARCHIVE=${1:-$APP_DIR/crysmona.tgz}
NAME=crysmona-api
KEEP=5

ENV_FILE=$APP_DIR/shared/.env
[ -f "$ARCHIVE" ] || { echo "No archive at $ARCHIVE"; exit 1; }
[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE"; exit 1; }
PORT=$(grep -E '^API_PORT=' "$ENV_FILE" | cut -d= -f2 | tr -d '\r" ' || true)
PORT=${PORT:-4000}

mkdir -p "$APP_DIR/releases" "$APP_DIR/logs"
RELEASE=$APP_DIR/releases/$(date +%Y-%m-%d_%H%M%S)
# Only a real symlink counts: on the first deploy there is nothing to roll back to.
PREVIOUS=""
if [ -L "$APP_DIR/current" ]; then
  PREVIOUS=$(readlink -f "$APP_DIR/current" || true)
fi

echo "Unpacking into $RELEASE"
mkdir -p "$RELEASE"
tar -xzf "$ARCHIVE" -C "$RELEASE"
ln -s "$ENV_FILE" "$RELEASE/.env"

echo "Installing packages"
cd "$RELEASE"
npm ci --no-audit --no-fund

start_api() {
  export NODE_ENV=production
  if pm2 describe "$NAME" >/dev/null 2>&1; then
    pm2 reload "$NAME" --update-env
  else
    pm2 start "$APP_DIR/current/server/index.ts" --name "$NAME" \
      --cwd "$APP_DIR/current" --interpreter node --node-args="--import tsx" \
      --max-memory-restart 500M --time \
      -o "$APP_DIR/logs/api.out.log" -e "$APP_DIR/logs/api.error.log"
  fi
}

echo "Switching to the new release"
ln -sfn "$RELEASE" "$APP_DIR/current"
start_api

echo "Checking the API on port $PORT"
for _ in $(seq 1 15); do
  if curl -fsS "http://127.0.0.1:$PORT/api/storefront" >/dev/null; then
    pm2 save >/dev/null
    # Keep the newest $KEEP releases.
    ls -1dt "$APP_DIR"/releases/*/ | tail -n +$((KEEP + 1)) | xargs -r rm -rf
    echo "Deployed $(basename "$RELEASE")."
    exit 0
  fi
  sleep 2
done

echo "The API did not start. Latest logs:"
pm2 logs "$NAME" --lines 30 --nostream || true
if [ -n "$PREVIOUS" ] && [ "$PREVIOUS" != "$RELEASE" ] && [ -d "$PREVIOUS/server" ]; then
  echo "Rolling back to $(basename "$PREVIOUS")"
  ln -sfn "$PREVIOUS" "$APP_DIR/current"
  start_api
fi
exit 1
