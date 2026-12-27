#!/usr/bin/env bash
set -euo pipefail

# Terfens 1-Klick-Backup-Skript
# Sichert alle Datenbanken & Highscore-Dateien (Schach, Chat, BESI, Guessr, Odyssey9)
# und behält automatisch die neuesten 7 Backup-Archive.

BACKUP_DIR="${BACKUP_DIR:-$HOME/terfens-backups}"
KEEP_COUNT="${KEEP_COUNT:-7}"
STAMP="$(date +%Y%m%d-%H%M%S)"
TMP_DIR="$(mktemp -d)"
ARCHIVE="$BACKUP_DIR/terfens-backup-$STAMP.tar.gz"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

mkdir -p "$BACKUP_DIR"

backup_dir() {
  local label="$1"
  local src="$2"
  if [ ! -d "$src" ]; then
    echo "Übersprungen: $label ($src nicht gefunden)"
    return 0
  fi
  local dest="$TMP_DIR/$label"
  mkdir -p "$dest"
  echo "Sichere $label ($src) ..."
  find "$src" -maxdepth 3 -type f | while IFS= read -r file; do
    local rel="${file#"$src"/}"
    local target="$dest/$rel"
    mkdir -p "$(dirname "$target")"
    case "$file" in
      *.db|*.sqlite|*.sqlite3)
        if command -v sqlite3 >/dev/null 2>&1; then
          sqlite3 "$file" ".backup '$target'" 2>/dev/null || cp -a "$file" "$target"
        else
          cp -a "$file" "$target"
        fi
        ;;
      *)
        cp -a "$file" "$target"
        ;;
    esac
  done
}

backup_dir "schach" "${SCHACH_DATA:-/opt/stacks/schach/data}"
backup_dir "chat" "${CHAT_DATA:-/opt/stacks/chat/data}"
backup_dir "besirunner" "${BESI_DATA:-/opt/stacks/besirunner/data}"
backup_dir "guessr" "${GUESSR_DATA:-/opt/stacks/guessr/data}"
backup_dir "odyssey9" "${ODYSSEY_DATA:-$HOME/2011-Jupiter-incitend/data}"

tar -czf "$ARCHIVE" -C "$TMP_DIR" .
echo "Backup erstellt: $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"

# Rotation: nur die neuesten KEEP_COUNT Backups behalten
mapfile -t archives < <(ls -1t "$BACKUP_DIR"/terfens-backup-*.tar.gz 2>/dev/null || true)
if [ "${#archives[@]}" -gt "$KEEP_COUNT" ]; then
  for old in "${archives[@]:$KEEP_COUNT}"; do
    rm -f "$old"
    echo "Altes Backup entfernt: $old"
  done
fi

echo "Fertig! Aktuelle Backups in $BACKUP_DIR:"
ls -lh "$BACKUP_DIR"/terfens-backup-*.tar.gz 2>/dev/null || true
