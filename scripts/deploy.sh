#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [[ -z "${APP_DIR:-}" ]]; then
  if [[ -f "$SCRIPT_DIR/package.json" ]]; then
    APP_DIR="$SCRIPT_DIR"
  else
    APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
  fi
fi
BRANCH="${BRANCH:-master}"
PM2_APP_NAME="${PM2_APP_NAME:-bekur-sales}"
PORT="${PORT:-3000}"
SYSTEMD_SERVICE="${SYSTEMD_SERVICE:-}"
SKIP_GIT="${SKIP_GIT:-false}"

log() {
  printf "\n[%s] %s\n" "$(date '+%Y-%m-%d %H:%M:%S')" "$1"
}

fail() {
  printf "\n[ERROR] %s\n" "$1" >&2
  exit 1
}

cd "$APP_DIR"

command -v node >/dev/null 2>&1 || fail "Node.js is not installed."
command -v npm >/dev/null 2>&1 || fail "npm is not installed."

if [[ ! -f ".env" ]]; then
  fail ".env file not found in $APP_DIR. Copy .env.example to .env and configure it first."
fi

# Load .env safely so migration and build checks have required variables
set -a
# shellcheck disable=SC1091
source .env
set +a

[[ -n "${DATABASE_URL:-}" ]] || fail "DATABASE_URL is not set in .env"
[[ -n "${DATABASE_URL_POOLED:-}" ]] || fail "DATABASE_URL_POOLED is not set in .env"
[[ -n "${AUTH_SECRET:-}" ]] || fail "AUTH_SECRET is not set in .env"

if [[ "$SKIP_GIT" != "true" ]] && [[ -d ".git" ]]; then
  log "Pulling latest changes from origin/$BRANCH..."
  git fetch --all --prune
  git checkout "$BRANCH"
  git pull --ff-only origin "$BRANCH"
fi

log "Installing dependencies..."
if [[ -f "package-lock.json" ]]; then
  npm ci
else
  npm install
fi

log "Running database migrations..."
npm run migration:run

log "Building Next.js production bundle..."
export NODE_ENV=production
npm run build

if [[ -n "$SYSTEMD_SERVICE" ]]; then
  log "Restarting systemd service: $SYSTEMD_SERVICE..."
  sudo systemctl restart "$SYSTEMD_SERVICE"
elif command -v pm2 >/dev/null 2>&1; then
  log "Deploying with PM2 ($PM2_APP_NAME on port $PORT)..."
  if pm2 describe "$PM2_APP_NAME" >/dev/null 2>&1; then
    PORT="$PORT" pm2 reload "$PM2_APP_NAME" --update-env
  else
    PORT="$PORT" pm2 start npm --name "$PM2_APP_NAME" -- start -- -p "$PORT"
  fi
  pm2 save
else
  fail "Neither PM2 nor SYSTEMD_SERVICE is configured. Install PM2 (npm i -g pm2) or pass SYSTEMD_SERVICE=<name>."
fi

log "Running health check on http://127.0.0.1:${PORT}/login..."
for attempt in {1..15}; do
  if curl -fsS "http://127.0.0.1:${PORT}/login" >/dev/null 2>&1; then
    log "Deployment succeeded! App is healthy on port ${PORT}."
    exit 0
  fi
  sleep 2
done

fail "App did not respond on http://127.0.0.1:${PORT}/login within 30s. Check logs (e.g. pm2 logs $PM2_APP_NAME)."
