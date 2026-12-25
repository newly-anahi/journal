#!/usr/bin/env bash
# Backs up the prod stack: pg_dump + audio tarball into backups/<timestamp>/,
# then uploads to the rclone remote journal-offsite every finished backup the bucket lacks.
# Runs nightly (launchd on the Mac, cron on a VPS).
#   ENV_FILE=.env.prod bash scripts/backup.sh
set -euo pipefail

cd "$(dirname "$0")/.."

# docker would otherwise read the lines pasted after this command.
exec < /dev/null

BACKUP_DIR=./backups
KEEP=14
ENV_FILE="${ENV_FILE:-.env.prod}"

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="$BACKUP_DIR/$stamp"
# Renamed to $dest only once both files verify: a failed run leaves no plausible-looking backup.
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
mkdir -p "$partial"

# pipefail makes a failed pg_dump fail the pipeline, not just gzip.
"${compose[@]}" exec -T db pg_dump -U journal --no-owner journal | gzip > "$partial/db.sql.gz"

# `run`, not `exec`: it works while the app container is down or restarting.
"${compose[@]}" run --rm --no-deps -T app tar -C /data/audio -cf - . > "$partial/audio.tar"

# An empty stream is a valid gzip, and passes a bare tar -tf.
gunzip -c "$partial/db.sql.gz" | tail -n 20 | grep 'PostgreSQL database dump complete' > /dev/null || { echo "Database dump is empty or cut off" >&2; exit 1; }
tar -tf "$partial/audio.tar" | grep -x './' > /dev/null || { echo "Voice note archive is empty or cut off" >&2; exit 1; }

mv "$partial" "$dest"

echo "Backup written to $dest"

# Keep the newest KEEP completed backups (timestamped names sort oldest first;
# *.partial dirs from a killed run don't match the pattern).
# shellcheck disable=SC2012
ls -1d "$BACKUP_DIR"/[0-9]*T*Z/ | sort -r | tail -n "+$((KEEP + 1))" | while read -r old; do
  rm -rf "$old"
done

# Last: a failed upload leaves the local work done.
failed="Journal copy to Google failed"
rclone copy --ignore-existing --include '/[0-9]*T*Z/**' "$BACKUP_DIR" journal-offsite:
echo "Offsite copies up to date"
