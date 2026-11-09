#!/usr/bin/env bash
# Start local development servers and confirm they are ready.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for service in backend frontend; do
  if [[ ! -d "$ROOT/$service/node_modules" ]]; then
    echo "Missing $service dependencies. Run: (cd $service && npm ci)" >&2
    exit 1
  fi
done
if [[ ! -f "$ROOT/backend/.env" ]]; then
  echo "Configure backend/.env first; see docs/LOCAL_SETUP.md." >&2
  exit 1
fi

# Fail before starting either server if a required port is occupied.
for port in 3001 5173; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port $port is already in use. Stop the existing server before restarting." >&2
    exit 1
  fi
done

# Test a real database query rather than relying on the HTTP liveness endpoint.
(cd "$ROOT/backend" && node -r dotenv/config <<'NODE'
const db = require('./src/config/database');
(async () => {
  try { await db.$queryRaw`SELECT 1`; }
  catch { console.error('Database unavailable. Check DATABASE_URL and start PostgreSQL.'); process.exitCode = 1; }
  finally { await db.$disconnect(); }
})();
NODE
)

BACKEND_PID=""
FRONTEND_PID=""
cleanup_failed_start() {
  [[ -z "$BACKEND_PID" ]] || kill "$BACKEND_PID" 2>/dev/null || true
  [[ -z "$FRONTEND_PID" ]] || kill "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup_failed_start EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
READY=0
(cd "$ROOT/backend" && exec node src/server.js) > /tmp/mashroute-backend.log 2>&1 &
BACKEND_PID=$!
(cd "$ROOT/frontend" && exec node node_modules/vite/bin/vite.js --host 0.0.0.0 --port 5173 --strictPort) > /tmp/mashroute-frontend.log 2>&1 &
FRONTEND_PID=$!

for attempt in {1..30}; do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null || ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    cat /tmp/mashroute-backend.log /tmp/mashroute-frontend.log >&2
    false
  fi
  if curl -fsS http://localhost:3001/health >/dev/null 2>&1 && curl -fsS http://localhost:5173/ >/dev/null 2>&1; then
    echo "$BACKEND_PID $FRONTEND_PID" > /tmp/mashroute-pids.txt
    echo "App ready: http://localhost:5173"
    echo "API ready: http://localhost:3001/health"
    echo "Logs: /tmp/mashroute-backend.log and /tmp/mashroute-frontend.log"
    READY=1
    break
  fi
  sleep 1
done
if [[ "$READY" != 1 ]]; then
  echo "Startup timed out. Check /tmp/mashroute-{backend,frontend}.log." >&2
  exit 1
fi
echo "Keep this terminal open; press Ctrl+C to stop both servers."
while kill -0 "$BACKEND_PID" 2>/dev/null && kill -0 "$FRONTEND_PID" 2>/dev/null; do
  sleep 2
done
echo "A server stopped. Check /tmp/mashroute-{backend,frontend}.log." >&2
exit 1
