#!/usr/bin/env bash
# Starts the prototype on port 8080 in the background (used by devcontainer.json).
# Safe to run again: does nothing if the server is already up.
cd "$(dirname "$0")/.." || exit 1

if curl -s -o /dev/null http://localhost:8080/; then
  echo "SEMY 2030 prototype already running on port 8080"
  exit 0
fi

setsid nohup python3 -m http.server 8080 -d prototype/site > /tmp/semy360-server.log 2>&1 < /dev/null &
echo "SEMY 2030 prototype started on port 8080 (log: /tmp/semy360-server.log)"
