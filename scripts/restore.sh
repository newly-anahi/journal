#!/usr/bin/env bash
# Restores a backup dir made by backup.sh into the prod stack, replacing the
# current database and audio.
#   bash scripts/restore.sh ./backups/20261110T030000Z
set -euo pipefail

cd "$(dirname "$0")/.."

src="${1:?usage: restore.sh <backup dir>}"
ENV_FILE="${ENV_FILE:-.env.prod}"

[ -f "$src/db.sql.gz" ] || { echo "Missing $src/db.sql.gz" >&2; exit 1; }
[ -f "$src/audio.tar" ] || { echo "Missing $src/audio.tar" >&2; exit 1; }

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

# The app is down while data is swapped, and `up` brings it back (re-running migrations).
"${compose[@]}" up -d db
"${compose[@]}" stop app

gunzip -c "$src/db.sql.gz" | "${compose[@]}" exec -T db psql -U journal -d journal -v ON_ERROR_STOP=1 --single-transaction -q

"${compose[@]}" run --rm --no-deps -T app sh -c 'find /data/audio -mindepth 1 -delete && tar -C /data/audio -xf -' < "$src/audio.tar"

"${compose[@]}" up -d app

echo "Restored $src"
