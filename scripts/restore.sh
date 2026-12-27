#!/usr/bin/env bash
# Restores a backup dir made by backup.sh into the prod stack: replaces the current
# database, and adds the backup's voice notes to the volume.
# They are in the files/ folder beside the dir, or in its own audio.tar.
#   bash scripts/restore.sh ./backups/2026-12/20261227T080000Z
set -euo pipefail

cd "$(dirname "$0")/.."

src="${1:?usage: restore.sh <backup dir>}"
ENV_FILE="${ENV_FILE:-.env.prod}"

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

files="$(dirname "$src")/files"

# Checked first: a broken or missing file stops the restore with nothing changed.
gunzip -c "$src/db.sql.gz" | tail -n 20 | grep 'PostgreSQL database dump complete' > /dev/null || { echo "Database dump is empty or cut off: $src/db.sql.gz" >&2; exit 1; }
if [ -e "$src/audio.tar" ]; then
  tar -tf "$src/audio.tar" | grep -x './' > /dev/null || { echo "Voice note archive is empty or cut off: $src/audio.tar" >&2; exit 1; }
elif [ ! -d "$files" ]; then
  echo "No voice notes for this backup: neither $src/audio.tar nor $files" >&2
  exit 1
fi

# The backup's voice notes, as one tar stream.
voice_notes() {
  if [ -e "$src/audio.tar" ]; then
    cat "$src/audio.tar"
  else
    # No macOS extras: the container's tar would not know them.
    COPYFILE_DISABLE=1 tar -C "$files" --no-xattrs -cf - .
  fi
}

"${compose[@]}" up -d --wait db

# Voice notes first, none deleted: if a later step fails, the old journal still has its files.
# Unpacked aside, then renamed: a cut-off restore never leaves a note half-written.
count="$(voice_notes | "${compose[@]}" run --rm --no-deps -T app sh -c '
  set -e
  new=/data/audio/.restore
  trap "rm -rf $new" EXIT
  rm -rf "$new"
  mkdir "$new"
  tar -C "$new" -xf -
  count=$(ls "$new" | wc -l)
  [ -z "$(ls "$new")" ] || mv -f "$new"/* /data/audio/
  echo $((count))
')"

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

echo "Restored $src. Voice note files put in: $count"
