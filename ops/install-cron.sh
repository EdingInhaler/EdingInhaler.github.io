#!/usr/bin/env bash
set -euo pipefail

# Terfens Auto-Backup Cronjob-Installer (idempotent)
# Installiert oder aktualisiert einen täglichen Cronjob für ops/backup-all.sh.

BACKUP_DIR="${BACKUP_DIR:-$HOME/terfens-backups}"
BACKUP_SCRIPT="${BACKUP_SCRIPT:-$HOME/EdingInhaler.github.io/ops/backup-all.sh}"
BACKUP_CRON="${BACKUP_CRON:-0 18 * * *}"
MARKER="# terfens-auto-backup"
LOG_FILE="$BACKUP_DIR/cron.log"

if [ ! -f "$BACKUP_SCRIPT" ]; then
  echo "Fehler: Backup-Skript nicht gefunden: $BACKUP_SCRIPT" >&2
  exit 1
fi

chmod +x "$BACKUP_SCRIPT"
mkdir -p "$BACKUP_DIR"

CRON_LINE="$BACKUP_CRON $BACKUP_SCRIPT >> $LOG_FILE 2>&1 $MARKER"
CURRENT_CRON="$(crontab -l 2>/dev/null || true)"
FILTERED_CRON="$(printf '%s\n' "$CURRENT_CRON" | grep -v "$MARKER" || true)"

{
  if [ -n "$FILTERED_CRON" ]; then
    printf '%s\n' "$FILTERED_CRON"
  fi
  printf '%s\n' "$CRON_LINE"
} | crontab -

echo "Cronjob installiert/aktualisiert:"
echo "  $CRON_LINE"
echo "Aktive Terfens-Backups in crontab:"
crontab -l | grep "$MARKER" || true
