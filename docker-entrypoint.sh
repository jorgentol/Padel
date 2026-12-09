#!/bin/sh
set -e
# Apply database migrations before starting the server.
# Set SKIP_MIGRATIONS=1 to start without migrating (e.g. a second replica).
if [ "${SKIP_MIGRATIONS:-0}" != "1" ]; then
  node /app/migrator/migrate.mjs
fi
exec node /app/server.js
