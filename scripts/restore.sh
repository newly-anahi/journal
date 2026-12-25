#!/usr/bin/env bash
# Restores a backup dir made by backup.sh into the prod stack: replaces the current
# database, and adds the backup's audio to the volume.
#   bash scripts/restore.sh ./backups/20261110T030000Z
set -euo pipefail

cd "$(dirname "$0")/.."

src="${1:?usage: restore.sh <backup dir>}"
ENV_FILE="${ENV_FILE:-.env.prod}"

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

# Checked first: a broken or empty file stops the restore with nothing changed.
gunzip -c "$src/db.sql.gz" | tail -n 20 | grep 'PostgreSQL database dump complete' > /dev/null || { echo "Database dump is empty or cut off: $src/db.sql.gz" >&2; exit 1; }
tar -tf "$src/audio.tar" | grep -x './' > /dev/null || { echo "Voice note archive is empty or cut off: $src/audio.tar" >&2; exit 1; }

"${compose[@]}" up -d --wait db

# Voice notes first, none deleted: if a later step fails, the old journal still has its files.
# Unpacked aside, then renamed: a cut-off restore never leaves a note half-written.
"${compose[@]}" run --rm --no-deps -T app sh -c '
  set -e
  new=/data/audio/.restore
  trap "rm -rf $new" EXIT
  rm -rf "$new"
  mkdir "$new"
  tar -C "$new" -xf -
  [ -z "$(ls "$new")" ] || mv -f "$new"/* /data/audio/
' < "$src/audio.tar"

"${compose[@]}" stop app

# A table newer than the backup would make its migration fail on the next start, so the
# schema is emptied first, in the same transaction.
# The transaction is in the stream: a cut-off stream holds no COMMIT, so the old journal stays.
{
  echo "BEGIN; DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
  gunzip -c "$src/db.sql.gz" && echo "COMMIT;"
} | "${compose[@]}" exec -T db psql -U journal -d journal -v ON_ERROR_STOP=1 -q || {
  "${compose[@]}" up -d app
  echo "Restore failed: the old journal is untouched and running again" >&2
  exit 1
}

"${compose[@]}" up -d app

echo "Restored $src"
