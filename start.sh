#!/bin/bash
# Start Velora Steps BD (production mode). Double-click friendly on macOS: run `chmod +x start.sh` once.
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
[ -d .output ] || npm run build
PORT=${PORT:-3000} HOST=127.0.0.1 node .output/server/index.mjs &
SERVER=$!
sleep 2
command -v open >/dev/null && open "http://localhost:${PORT:-3000}"
echo "Velora Steps BD running at http://localhost:${PORT:-3000}  (Ctrl+C to stop)"
wait $SERVER
