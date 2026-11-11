#!/usr/bin/env bash
# Backs up the prod stack: pg_dump + audio tarball into BACKUP_DIR/<timestamp>/.
# Run from the repo root, nightly (launchd on the Mac, cron on a VPS). Everything stored is ciphertext
# apart from dates and ids.
#   KEEP=14 BACKUP_DIR=./backups ENV_FILE=.env.prod bash scripts/backup.sh
set -euo pipefail

cd "$(dirname "$0")/.."

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${KEEP:-14}"
ENV_FILE="${ENV_FILE:-.env.prod}"

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="$BACKUP_DIR/$stamp"
partial="$dest.partial"

# Built in <timestamp>.partial and renamed only once both files verify, so a
# failed run never leaves a plausible-looking backup behind (the EXIT trap
# removes the partial dir; after the rename it has nothing left to remove).
trap 'rm -rf "$partial"' EXIT
mkdir -p "$partial"

# pipefail makes a failed pg_dump fail the pipeline, not just gzip.
"${compose[@]}" exec -T db pg_dump -U journal --clean --if-exists --no-owner journal | gzip > "$partial/db.sql.gz"
gzip -t "$partial/db.sql.gz"

"${compose[@]}" exec -T app tar -C /data/audio -cf - . > "$partial/audio.tar"
tar -tf "$partial/audio.tar" > /dev/null

mv "$partial" "$dest"

echo "Backup written to $dest"

# Keep the newest KEEP completed backups (timestamped names sort oldest first;
# *.partial dirs from a killed run don't match the pattern).
# shellcheck disable=SC2012
ls -1d "$BACKUP_DIR"/[0-9]*T*Z/ | sort -r | tail -n "+$((KEEP + 1))" | while read -r old; do
  rm -rf "$old"
done

# ============= OFFSITE HOOK =============
# The offsite target is an open question (PLAN.md), so nothing is copied yet.
# Put the copy here, e.g. `rclone copy "$dest" remote:journal-backups/$(basename "$dest")`.
# Backups are safe to ship: ciphertext apart from dates and ids.
