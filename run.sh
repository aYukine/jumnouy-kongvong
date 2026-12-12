#!/usr/bin/env bash
# Usage: ./run.sh <dev|deploy> <start|stop|restart|status|build> [port] [--lan]
#
#   --lan   listen on the local network (0.0.0.0) instead of only this machine. Plain http on a LAN address is not a
#           "secure context": phones cannot use the camera scanner or install the app there (use a tunnel/HTTPS for that).
#
#   e.g.   ./run.sh deploy start          # builds + serves on :18732
#          ./run.sh deploy restart 9000   # rebuild + serve on :9000 (point your tunnel at it)
#
#   dev     Native, hot reload: Vite on :8080 + FastAPI (--reload) on :8081.
#           Open http://127.0.0.1:8080 . Own throwaway DB: data/app-dev.db
#   deploy  Docker: builds the image (frontend build + FastAPI) and runs ONE container on :18732
#           serving the API and the UI. Consent/audit DB lives in the `jomnuy-data` volume.
#           Published on 127.0.0.1 only; put HTTPS (Caddy/nginx) in front for phones/PWA install.
#   build   (action) dev: build frontend into frontend/dist.  deploy: build the Docker image.
#
# Dev bootstraps .venv and npm packages on first run.
# Overrides (env): CHHAT_PORT, CHHAT_HOST (dev), CHHAT_BIND (deploy publish address), CHHAT_API_PORT (dev), CHHAT_DB (dev).
# Token: CAMDX_TOKEN in .env (never logged; Docker gets it at runtime, it is not baked into the image).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN="$ROOT/.run"
VENV="$ROOT/.venv"
FE="$ROOT/frontend"
ARGS=(); for a in "$@"; do if [ "$a" = "--lan" ]; then LAN=1; else ARGS+=("$a"); fi; done
set -- "${ARGS[@]}"
usage() { echo "Usage: $0 <dev|deploy> <start|stop|restart|status|build> [port] [--lan]" >&2; exit 2; }
[ $# -ge 2 ] && [ $# -le 3 ] || usage
MODE="$1"; ACTION="$2"
if [ -n "${3:-}" ]; then
  [[ "$3" =~ ^[0-9]+$ ]] && [ "$3" -ge 1 ] && [ "$3" -le 65535 ] || { echo "port must be a number 1-65535" >&2; exit 2; }
  CHHAT_PORT="$3"   # explicit port wins over the env var and the default
fi

case "$MODE" in
  dev)    DEF_PORT=8080; DEF_DB="$ROOT/data/app-dev.db" ;;
  deploy) DEF_PORT=18732; DEF_DB="$ROOT/data/app.db" ;;
  *) usage ;;
esac
if [ -n "${LAN:-}" ]; then export CHHAT_HOST=0.0.0.0 CHHAT_BIND=0.0.0.0; fi
lan_ip() { hostname -I 2>/dev/null | awk '{print $1}'; }
shown() { local h="${1:-127.0.0.1}"; [ "$h" = 0.0.0.0 ] && h="$(lan_ip)"; echo "${h:-127.0.0.1}"; }   # the address to print/open
export CHHAT_MODE="$MODE"
export CHHAT_HOST="${CHHAT_HOST:-127.0.0.1}"
export CHHAT_PORT="${CHHAT_PORT:-$DEF_PORT}"
export CHHAT_DB="${CHHAT_DB:-$DEF_DB}"
API_PORT="${CHHAT_API_PORT:-8081}"
[ "$MODE" = dev ] && export CHHAT_LOGIN_LIMIT="${CHHAT_LOGIN_LIMIT:-60}"   # dev: relaxed sign-in throttle (tests try many bad cards)
mkdir -p "$RUN" "$ROOT/data"

# ---------------------------------------------------------------- process helpers
pidfile() { echo "$RUN/$MODE-$1.pid"; }
logfile() { echo "$RUN/$MODE-$1.log"; }
read_pid() { [ -f "$(pidfile "$1")" ] && cat "$(pidfile "$1")" || true; }
# alive AND really ours (guards against a recycled pid): cmdline must contain $2
is_ours() { local pid="$1"; [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && grep -qa "$2" "/proc/$pid/cmdline" 2>/dev/null; }

# spawn <name> <cmdline-pattern> <dir> <cmd...>   (setsid may fork, so the child writes its own pid then exec's)
spawn() {
  local name="$1" pat="$2" dir="$3"; shift 3
  local pid; pid="$(read_pid "$name")"
  if is_ours "$pid" "$pat"; then echo "  $name already running (pid $pid)"; return 0; fi
  rm -f "$(pidfile "$name")"
  # exec (not a plain background list) so no helper subshell lingers holding our stdout open.
  ( cd "$dir" && exec setsid nohup bash -c 'echo $$ >"$1"; shift; exec "$@"' _ "$(pidfile "$name")" "$@" >>"$(logfile "$name")" 2>&1 </dev/null ) &
  for _ in $(seq 1 20); do [ -s "$(pidfile "$name")" ] && break; sleep 0.1; done
  echo "  $name started (pid $(read_pid "$name"))  log: .run/$MODE-$name.log"
}

halt() {  # halt <name> <pattern>
  local name="$1" pat="$2" pid; pid="$(read_pid "$name")"
  if ! is_ours "$pid" "$pat"; then echo "  $name not running"; rm -f "$(pidfile "$name")"; return 0; fi
  kill "$pid" 2>/dev/null || true
  for _ in $(seq 1 30); do is_ours "$pid" "$pat" || break; sleep 0.2; done
  is_ours "$pid" "$pat" && kill -9 "$pid" 2>/dev/null || true
  rm -f "$(pidfile "$name")"
  echo "  $name stopped"
}

wait_http() {  # wait_http <url> <name>
  for _ in $(seq 1 50); do curl -fsS -o /dev/null "$1" 2>/dev/null && return 0; sleep 0.2; done
  echo "  $2 is not answering at $1; see .run/$MODE-*.log" >&2; return 1
}

# ---------------------------------------------------------------- bootstrap
need_cmd() { command -v "$1" >/dev/null || { echo "$1 is required" >&2; exit 1; }; }
ensure_backend() {
  need_cmd python3; need_cmd curl
  [ -f "$ROOT/.env" ] && grep -q '^CAMDX_TOKEN' "$ROOT/.env" || { echo "CAMDX_TOKEN missing in .env" >&2; exit 1; }
  [ -x "$VENV/bin/python" ] || { echo "  creating .venv ..."; python3 -m venv "$VENV"; }
  if [ ! -f "$VENV/.installed" ] || [ "$ROOT/backend/requirements.txt" -nt "$VENV/.installed" ]; then
    echo "  installing backend packages ..."; "$VENV/bin/pip" install -q -r "$ROOT/backend/requirements.txt"; touch "$VENV/.installed"
  fi
}
ensure_frontend() {
  need_cmd node; need_cmd npm
  if [ ! -d "$FE/node_modules" ] || [ "$FE/package-lock.json" -nt "$FE/node_modules/.package-lock.json" ]; then
    echo "  installing frontend packages ..."; (cd "$FE" && npm ci --silent 2>/dev/null || npm install --silent)
  fi
}
build_frontend() { ensure_frontend; echo "  building frontend ..."; (cd "$FE" && npm run build --silent); }

# ---------------------------------------------------------------- docker (deploy)
COMPOSE=(docker compose -f "$ROOT/docker-compose.yml" --project-directory "$ROOT")
need_docker() {
  need_cmd docker
  docker compose version >/dev/null 2>&1 || { echo "docker compose plugin is required" >&2; exit 1; }
  [ -f "$ROOT/.env" ] && grep -q '^CAMDX_TOKEN' "$ROOT/.env" || { echo "CAMDX_TOKEN missing in .env" >&2; exit 1; }
}
docker_start() {
  need_docker
  echo "deploy (docker):"
  "${COMPOSE[@]}" up -d --build
  echo "  waiting for the container to become healthy ..."
  local st=""
  for _ in $(seq 1 60); do
    st="$(docker inspect -f '{{.State.Health.Status}}' jomnuy 2>/dev/null || true)"
    [ "$st" = healthy ] && { echo "  -> http://$(shown "${CHHAT_BIND:-127.0.0.1}"):$CHHAT_PORT"; return 0; }
    [ "$st" = unhealthy ] && break
    sleep 1
  done
  echo "  container is '$st'; last log lines:" >&2; docker logs --tail 15 jomnuy >&2 || true; return 1
}

# ---------------------------------------------------------------- actions
UVICORN=("$VENV/bin/python" -m uvicorn app.main:app --app-dir "$ROOT/backend")

do_start() {
  if [ "$MODE" = deploy ]; then docker_start; return; fi
  ensure_backend
  if [ "$MODE" = dev ]; then
    ensure_frontend
    echo "dev:"
    spawn api uvicorn "$ROOT" "${UVICORN[@]}" --host 127.0.0.1 --port "$API_PORT" --reload --reload-dir "$ROOT/backend"
    CHHAT_API="http://127.0.0.1:$API_PORT" spawn web vite "$FE" ./node_modules/.bin/vite
    wait_http "http://127.0.0.1:$API_PORT/api/docs" api && wait_http "http://$CHHAT_HOST:$CHHAT_PORT/" web
    echo "  -> http://$(shown "$CHHAT_HOST"):$CHHAT_PORT   (API docs: http://127.0.0.1:$API_PORT/api/docs; the API itself stays private)"
  fi
}
do_stop() {
  if [ "$MODE" = deploy ]; then need_cmd docker; echo "deploy (docker):"; "${COMPOSE[@]}" down; return; fi
  echo "$MODE:"
  [ "$MODE" = dev ] && halt web vite
  halt api uvicorn
}
do_status() {
  if [ "$MODE" = deploy ]; then need_cmd docker; "${COMPOSE[@]}" ps; docker inspect -f 'health: {{.State.Health.Status}}' jomnuy 2>/dev/null; return; fi
  local rc=0 name pat
  for name in api web; do
    pat=uvicorn; [ "$name" = web ] && pat=vite
    if is_ours "$(read_pid "$name")" "$pat"; then echo "$MODE/$name running (pid $(read_pid "$name"))"; else echo "$MODE/$name not running"; rc=1; fi
  done
  return $rc
}

case "$ACTION" in
  start)   do_start ;;
  stop)    do_stop ;;
  restart) do_stop; do_start ;;
  status)  do_status ;;
  build)   if [ "$MODE" = deploy ]; then need_docker; "${COMPOSE[@]}" build; else build_frontend; fi ;;
  *) usage ;;
esac
