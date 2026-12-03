#!/usr/bin/env bash
# Starts the prototype on port 8080 in the background (used by devcontainer.json,
# and safe to run by hand). If something is already on 8080 but does not serve the
# prototype (e.g. a server started from the wrong folder), it is replaced.
cd "$(dirname "$0")/.." || exit 1

if curl -sfI http://localhost:8080/semy-2030/ 2>/dev/null | grep -qi "^cache-control: no-cache"; then
  echo "SEMY 2030 prototype already running on port 8080"
  exit 0
fi

if curl -s -o /dev/null http://localhost:8080/; then
  echo "Port 8080 is serving an old or wrong server. Restarting it..."
  pkill -f "http.server 8080" || true
  pkill -f "prototype/serve.py" || true
  sleep 1
fi

setsid nohup python3 prototype/serve.py 8080 > /tmp/semy360-server.log 2>&1 < /dev/null &
sleep 1
if curl -sf -o /dev/null http://localhost:8080/semy-2030/; then
  echo "SEMY 2030 prototype started on port 8080"
else
  echo "Could not start the server on port 8080. Details: /tmp/semy360-server.log"
  exit 1
fi
