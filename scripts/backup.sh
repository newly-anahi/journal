#!/usr/bin/env bash
# Backs up the prod stack: pg_dump into backups/<month>/<timestamp>/, and the stored files that dump
# names into backups/<month>/files/, each copied once a month. Then uploads to the rclone remote
# journal-offsite what the bucket lacks.
# Runs nightly (launchd on the Mac, cron on a VPS).
#   ENV_FILE=.env.prod bash scripts/backup.sh
set -euo pipefail

cd "$(dirname "$0")/.."

# docker would otherwise read the lines pasted after this command.
exec < /dev/null

BACKUP_DIR=./backups
KEEP=14
ENV_FILE="${ENV_FILE:-.env.prod}"

# Globs for the names of backup folders and month folders.
STAMP='[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z'
MONTH='[0-9][0-9][0-9][0-9]-[0-9][0-9]'
# The shape of a storage key, and of a row id.
UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
month="$BACKUP_DIR/${stamp:0:4}-${stamp:4:2}"
dest="$month/$stamp"
# Renamed to $dest only once all of it verifies: a failed run leaves no plausible-looking backup.
partial="$dest.partial"

failed="Journal backup failed"
# The partial folder, once this run has made it.
mine=""
on_exit() {
  local status=$?
  [ -z "$mine" ] || rm -rf "$mine" || true
  if [ "$status" -ne 0 ] && command -v osascript > /dev/null; then
    osascript -e "display notification \"See backups/backup.log\" with title \"$failed\"" || true
  fi
}
trap on_exit EXIT
mkdir -p "$month"
# Fails for a second run in the same second, which would share the folder.
mkdir "$partial"
mine="$partial"
[ ! -e "$dest" ] || { echo "A backup of this second exists: $dest" >&2; exit 1; }
mkdir -p "$month/files"

# pipefail makes a failed pg_dump fail the pipeline, not just gzip.
"${compose[@]}" exec -T db pg_dump -U journal --no-owner journal | gzip > "$partial/db.sql.gz"

# An empty stream is a valid gzip.
gunzip -c "$partial/db.sql.gz" | tail -n 20 | grep 'PostgreSQL database dump complete' > /dev/null || { echo "Database dump is empty or cut off" >&2; exit 1; }

# Every uuid in the dump, less the files this month holds. No table is named.
gunzip -c "$partial/db.sql.gz" | { LC_ALL=C grep -oE "$UUID" || [ $? -eq 1 ]; } | LC_ALL=C sort -u > "$partial/named"
ls "$month/files" | LC_ALL=C sort > "$partial/held"
LC_ALL=C comm -23 "$partial/named" "$partial/held" > "$partial/wanted"

# `run`, not `exec`: it works while the app container is down or restarting.
"${compose[@]}" run --rm --no-deps -T app sh -c '
  set -e
  cd /data/audio
  # A folder that cannot be listed fails here, never passes as empty.
  ls > /dev/null
  {
    while IFS= read -r name; do
      [ ! -f "$name" ] || echo "$name"
    done
    # Last in the stream: a cut-off one ends without it.
    echo ./
  } | tar -cf - --no-recursion -T -
' < "$partial/wanted" > "$partial/new.tar"

tar -tf "$partial/new.tar" | tail -n 1 | grep -x './' > /dev/null || { echo "Voice note archive is empty or cut off" >&2; exit 1; }

mkdir "$partial/new"
tar -C "$partial/new" -xf "$partial/new.tar"
# One rename each: a file in files/ is always whole.
for file in "$partial/new"/*; do
  [ ! -e "$file" ] || mv -f "$file" "$month/files/"
done
rm -rf "$partial/new" "$partial/new.tar" "$partial/named" "$partial/held" "$partial/wanted"

mv "$partial" "$dest"
mine=""

echo "Backup written to $dest"

# The finished backups, newest first, as paths under backups/.
# Those from before month folders sit at the top.
list_backups() {
  local dir
  for dir in "$BACKUP_DIR"/$STAMP "$BACKUP_DIR"/$MONTH/$STAMP; do
    [ -d "$dir" ] || continue
    echo "${dir##*/} ${dir#"$BACKUP_DIR"/}"
  done | sort -r | cut -d ' ' -f 2
}

# Keep the newest KEEP.
list_backups | tail -n "+$((KEEP + 1))" | while read -r old; do
  rm -rf "$BACKUP_DIR/$old"
done

# A killed run's leftover, at either depth. No run lasts a day.
for leftover in "$BACKUP_DIR"/$STAMP.partial "$BACKUP_DIR"/$MONTH/$STAMP.partial; do
  [ -d "$leftover" ] || continue
  [ -z "$(find "$leftover" -maxdepth 0 -mmin +1440)" ] || rm -rf "$leftover"
done

# A month goes whole once it holds no backup, finished or being made.
for old in "$BACKUP_DIR"/$MONTH; do
  for held in "$old"/$STAMP "$old"/*.partial; do
    [ ! -e "$held" ] || continue 2
  done
  rm -rf "$old"
done

# Last: a failed upload leaves the local work done.
failed="Journal copy to Google failed"
# Listed before the files go up: every listed one's files are in files/ by now.
finished="$(list_backups)"
# Files first: a dump in the bucket has its files there.
for files in "$BACKUP_DIR"/$MONTH/files; do
  [ -d "$files" ] || continue
  rclone copy --ignore-existing "$files" "journal-offsite:${files#"$BACKUP_DIR"/}"
done
for backup in $finished; do
  # Another run may have pruned it since.
  [ -d "$BACKUP_DIR/$backup" ] || continue
  rclone copy --ignore-existing "$BACKUP_DIR/$backup" "journal-offsite:$backup"
done
echo "Offsite copies up to date"
