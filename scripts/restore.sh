#!/usr/bin/env bash
# Restores a backup dir made by backup.sh into the prod stack: replaces the current
# database, and adds the backup's voice notes and photos to the volume.
# They are in the files/ folder beside the dir, listed in its files.txt, or in its own audio.tar.
#   bash scripts/restore.sh ./backups/2026-12/20261227T080000Z
set -euo pipefail

cd "$(dirname "$0")/.."

src="${1:?usage: restore.sh <backup dir>}"
ENV_FILE="${ENV_FILE:-.env.prod}"

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

files="$(dirname "$src")/files"

# Checked first: a broken or unfinished backup stops the restore with nothing changed.
gunzip -c "$src/db.sql.gz" | tail -n 20 | grep 'PostgreSQL database dump complete' > /dev/null || { echo "Database dump is empty or cut off: $src/db.sql.gz" >&2; exit 1; }
# Added to the last line.
note=""
# file_stream is the command that streams them, as one tar.
if [ -e "$src/audio.tar" ]; then
  tar -tf "$src/audio.tar" | grep -x './' > /dev/null || { echo "Voice note and photo archive is empty or cut off: $src/audio.tar" >&2; exit 1; }
  file_stream=(cat "$src/audio.tar")
elif [ -e "$src/files.txt" ]; then
  # A bucket keeps no empty folder, so no files/ means no files.
  if [ -d "$files" ]; then
    # No macOS extras: the container's tar would not know them.
    file_stream=(env COPYFILE_DISABLE=1 tar -C "$files" --no-xattrs -cf - .)
    held="$(ls "$files")"
  else
    file_stream=(tar -cf - -T /dev/null)
    held=""
  fi
  # A listed file that's gone doesn't stop it: the rest is still worth having.
  total=$(($(wc -l < "$src/files.txt")))
  missing=$(($(echo "$held" | LC_ALL=C sort | LC_ALL=C comm -13 - "$src/files.txt" | wc -l)))
  if [ "$missing" -eq 0 ]; then
    summary="All $total voice note and photo files are in"
  else
    summary="$missing of $total voice note and photo files are missing"
  fi
  echo "$summary"
  note=". $summary"
else
  echo "No list of voice notes and photos for this backup: neither $src/audio.tar nor $src/files.txt" >&2
  exit 1
fi

"${compose[@]}" up -d --wait db

# Voice notes and photos first, none deleted: if a later step fails, the old journal still has its files.
# Unpacked aside, then renamed: a cut-off restore never leaves a file half-written.
count="$("${file_stream[@]}" | "${compose[@]}" run --rm --no-deps -T app sh -c '
  set -e
  new=/data/audio/.restore
  trap "rm -rf $new" EXIT
  rm -rf "$new"
  mkdir "$new"
  tar -C "$new" -xf -
  ls "$new" | wc -l
  [ -z "$(ls "$new")" ] || mv -f "$new"/* /data/audio/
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

echo "Restored $src. Voice note and photo files put in: $((count))$note"
