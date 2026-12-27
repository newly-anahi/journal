#!/usr/bin/env bash
# Backs up the prod stack: pg_dump into backups/<month>/<timestamp>/, and the stored files that dump
# names into backups/<month>/files/, each copied once a month, listed in the backup's files.txt.
# Then uploads to the rclone remote journal-offsite what the bucket lacks.
# Runs nightly (launchd on the Mac, cron on a VPS).
#   ENV_FILE=.env.prod bash scripts/backup.sh
set -euo pipefail

cd "$(dirname "$0")/.."

# docker would otherwise read the lines pasted after this command.
exec < /dev/null
# One sort order for ls, sort and comm.
export LC_ALL=C

BACKUP_DIR=./backups
KEEP=14
ENV_FILE="${ENV_FILE:-.env.prod}"

# Globs for the names of backup folders and month folders.
STAMP_GLOB='[0-9]*T*Z'
MONTH_GLOB='[0-9][0-9][0-9][0-9]-[0-9][0-9]'
# The shape of a storage key, and of a row id.
UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
month_dir="$BACKUP_DIR/${stamp:0:4}-${stamp:4:2}"
dest="$month_dir/$stamp"
# Renamed to $dest only once all of it verifies: a failed run leaves no plausible-looking backup.
partial="$dest.partial"

failed="Journal backup failed"
on_exit() {
  local status=$?
  rm -rf "$partial" || true
  if [ "$status" -ne 0 ] && command -v osascript > /dev/null; then
    osascript -e "display notification \"See backups/backup.log\" with title \"$failed\"" || true
  fi
}
trap on_exit EXIT
mkdir -p "$partial" "$month_dir/files"

# pipefail makes a failed pg_dump fail the pipeline, not just gzip.
"${compose[@]}" exec -T db pg_dump -U journal --no-owner journal | gzip > "$partial/db.sql.gz"

# An empty stream is a valid gzip.
gunzip -c "$partial/db.sql.gz" | tail -n 20 | grep 'PostgreSQL database dump complete' > /dev/null || { echo "Database dump is empty or cut off" >&2; exit 1; }

# Every uuid in the dump, row ids too: no table is named.
gunzip -c "$partial/db.sql.gz" | { grep -oE "$UUID" || [ $? -eq 1 ]; } | sort -u > "$partial/named"

# Sends the container those this month lacks.
# `run`, not `exec`: it works while the app container is down or restarting.
ls "$month_dir/files" | comm -13 - "$partial/named" | "${compose[@]}" run --rm --no-deps -T app sh -c '
  set -e
  cd /data/audio
  {
    while IFS= read -r name; do
      [ ! -f "$name" ] || echo "$name"
    done
    # Last in the stream: a cut-off one ends without it.
    echo ./
  } | tar -cf - --no-recursion -T -
' > "$partial/new.tar"

tar -tf "$partial/new.tar" | tail -n 1 | grep -x './' > /dev/null || { echo "Voice note and photo archive is empty or cut off" >&2; exit 1; }

mkdir "$partial/new"
tar -C "$partial/new" -xf "$partial/new.tar"
# On disk before named: a later run never copies a name again.
sync
# One rename each: a file in files/ is always whole.
[ -z "$(ls "$partial/new")" ] || mv -f "$partial/new"/* "$month_dir/files/"
# What a restore of this dump needs.
ls "$month_dir/files" | comm -12 - "$partial/named" > "$partial/files.txt"
rm -rf "$partial/new" "$partial/new.tar" "$partial/named"

mv "$partial" "$dest"

echo "Backup written to $dest"

# The finished backups, newest first, as paths under backups/.
# Those from before month folders sit at the top.
list_backups() {
  local dir
  for dir in "$BACKUP_DIR"/$STAMP_GLOB "$BACKUP_DIR"/$MONTH_GLOB/$STAMP_GLOB; do
    [ -d "$dir" ] || continue
    echo "${dir##*/} ${dir#"$BACKUP_DIR"/}"
  done | sort -r | cut -d ' ' -f 2
}

# Keep the newest KEEP.
list_backups | tail -n "+$((KEEP + 1))" | while read -r old; do
  rm -rf "$BACKUP_DIR/$old"
done

# A killed run's leftover, at either depth. No run lasts a day.
find "$BACKUP_DIR" -maxdepth 2 -name '*.partial' -mmin +1440 -exec rm -rf {} +

# A month goes once it holds nothing but files/.
for old in "$BACKUP_DIR"/$MONTH_GLOB; do
  # On its own line: a failed listing ends the run.
  names="$(ls "$old")"
  printf '%s' "$names" | grep -vx files > /dev/null || rm -rf "$old"
done

# Last: a failed upload leaves the local work done.
failed="Journal copy to Google failed"
# Listed before the files go up: every listed one's files are in files/ by now.
finished="$(list_backups)"
# Files first: a dump in the bucket has its files there.
rclone copy --ignore-existing --include "/$MONTH_GLOB/files/**" "$BACKUP_DIR" journal-offsite:
for backup in $finished; do
  rclone copy --ignore-existing "$BACKUP_DIR/$backup" "journal-offsite:$backup"
done
echo "Offsite copies up to date"
