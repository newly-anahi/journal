#!/usr/bin/env bash
# Backs up the prod stack: pg_dump + audio tarball into BACKUP_DIR/<timestamp>/.
# Run from the repo root on the VPS (cron). Everything stored is ciphertext
# apart from dates and ids.
#   KEEP=14 BACKUP_DIR=./backups ENV_FILE=.env.prod bash scripts/backup.sh
set -euo pipefail

cd "$(dirname "$0")/.."

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${KEEP:-14}"
ENV_FILE="${ENV_FILE:-.env.prod}"

compose=(docker compose -f docker-compose.prod.yml --env-file "$ENV_FILE")

dest="$BACKUP_DIR/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$dest"

# Written to a temp name and renamed, so a failed run never leaves a
# plausible-looking partial file behind.
"${compose[@]}" exec -T db pg_dump -U journal --clean --if-exists --no-owner journal | gzip > "$dest/db.sql.gz.part"
mv "$dest/db.sql.gz.part" "$dest/db.sql.gz"

"${compose[@]}" exec -T app tar -C /data/audio -cf - . > "$dest/audio.tar.part"
mv "$dest/audio.tar.part" "$dest/audio.tar"

echo "Backup written to $dest"

# Keep the newest KEEP backups (timestamped names sort oldest first).
# shellcheck disable=SC2012
ls -1d "$BACKUP_DIR"/*/ | sort -r | tail -n "+$((KEEP + 1))" | while read -r old; do
  rm -rf "$old"
done

# ============= OFFSITE HOOK =============
# The offsite target is an open question (PLAN.md), so nothing is copied yet.
# Put the copy here, e.g. `rclone copy "$dest" remote:journal-backups/$(basename "$dest")`.
# Backups are safe to ship: ciphertext apart from dates and ids.
