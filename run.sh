#!/usr/bin/env bash
# Usage: ./run.sh <dev|deploy> <start|stop|restart|status>
#
#   dev     127.0.0.1:8080  own throwaway DB (data/app-dev.db), no asset caching
#   deploy  127.0.0.1:8000  real DB (data/app.db), short asset caching.
#           Put HTTPS (nginx/caddy) in front; installing the PWA needs HTTPS.
#
# Overrides (env): CHHAT_PORT, CHHAT_HOST, CHHAT_DB.  Token: CAMDX_TOKEN in .env (never logged).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN="$ROOT/.run"
usage() { echo "Usage: $0 <dev|deploy> <start|stop|restart|status>" >&2; exit 2; }
[ $# -eq 2 ] || usage
MODE="$1"; ACTION="$2"

case "$MODE" in
  dev)    DEF_PORT=8080; DEF_DB="$ROOT/data/app-dev.db" ;;
  deploy) DEF_PORT=8000; DEF_DB="$ROOT/data/app.db" ;;
  *) usage ;;
esac
export CHHAT_MODE="$MODE"
export CHHAT_HOST="${CHHAT_HOST:-127.0.0.1}"
export CHHAT_PORT="${CHHAT_PORT:-$DEF_PORT}"
export CHHAT_DB="${CHHAT_DB:-$DEF_DB}"

PIDFILE="$RUN/$MODE.pid"
LOGFILE="$RUN/$MODE.log"
mkdir -p "$RUN" "$ROOT/data"

is_ours() {  # pid alive AND really our server (guards against a recycled pid)
  local pid="$1"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && grep -qa "server/app.py" "/proc/$pid/cmdline" 2>/dev/null
}
read_pid() { [ -f "$PIDFILE" ] && cat "$PIDFILE" || true; }

do_start() {
  [ -f "$ROOT/.env" ] && grep -q '^CAMDX_TOKEN' "$ROOT/.env" || { echo "CAMDX_TOKEN missing in .env" >&2; exit 1; }
  command -v curl >/dev/null || { echo "curl is required" >&2; exit 1; }
  local pid; pid="$(read_pid)"
  if is_ours "$pid"; then echo "$MODE already running (pid $pid) on port $CHHAT_PORT"; return 0; fi
  rm -f "$PIDFILE"
  # setsid may fork, so the child writes its own pid, then exec's python (same pid).
  (cd "$ROOT" && setsid nohup bash -c 'echo $$ >"$1"; exec python3 server/app.py' _ "$PIDFILE" >>"$LOGFILE" 2>&1 &)
  for _ in $(seq 1 20); do [ -s "$PIDFILE" ] && break; sleep 0.1; done
  pid="$(read_pid)"
  for _ in $(seq 1 25); do   # wait up to ~5s for it to answer
    if ! kill -0 "$pid" 2>/dev/null; then echo "$MODE failed to start; last log lines:" >&2; tail -n 8 "$LOGFILE" >&2; rm -f "$PIDFILE"; exit 1; fi
    curl -fsS -o /dev/null "http://$CHHAT_HOST:$CHHAT_PORT/" 2>/dev/null && { echo "$MODE started (pid $pid) -> http://$CHHAT_HOST:$CHHAT_PORT  log: .run/$MODE.log"; return 0; }
    sleep 0.2
  done
  echo "$MODE started (pid $pid) but not answering yet; see .run/$MODE.log" >&2
}

do_stop() {
  local pid; pid="$(read_pid)"
  if ! is_ours "$pid"; then echo "$MODE not running"; rm -f "$PIDFILE"; return 0; fi
  kill "$pid"
  for _ in $(seq 1 25); do is_ours "$pid" || break; sleep 0.2; done
  if is_ours "$pid"; then kill -9 "$pid"; fi
  rm -f "$PIDFILE"
  echo "$MODE stopped"
}

do_status() {
  local pid; pid="$(read_pid)"
  if is_ours "$pid"; then echo "$MODE running (pid $pid) -> http://$CHHAT_HOST:$CHHAT_PORT"; else echo "$MODE not running"; return 1; fi
}

case "$ACTION" in
  start)   do_start ;;
  stop)    do_stop ;;
  restart) do_stop; do_start ;;
  status)  do_status ;;
  *) usage ;;
esac
