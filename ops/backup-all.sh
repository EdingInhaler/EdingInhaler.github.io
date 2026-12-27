#!/usr/bin/env bash
set -euo pipefail

# Terfens 1-Klick-Backup-Skript
# Sichert die Daten direkt aus den Docker-Named-Volumes (/app/data bzw. /data)
# mit Host-Ordner-Fallback für Schach, Chat, BESI, Guessr und Odyssey 9.
# Behält automatisch die neuesten 7 Backup-Archive.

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

backup_container_or_dir() {
  local label="$1"
  local container="$2"
  local fallback_dir="$3"
  local dest="$TMP_DIR/$label"

  if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "$container"; then
    mkdir -p "$dest"
    if docker cp "$container:/app/data/." "$dest/" 2>/dev/null || docker cp "$container:/data/." "$dest/" 2>/dev/null; then
      local count size
      count="$(find "$dest" -type f | wc -l | tr -d ' ')"
      size="$(du -sh "$dest" | cut -f1)"
      echo "Gesichert (Container $container): $label — $count Datei(en), $size"
      return 0
    fi
    rmdir "$dest" 2>/dev/null || true
    echo "Übersprungen: $label (kein /app/data oder /data im Container $container)"
    return 0
  fi

  if [ -d "$fallback_dir" ]; then
    mkdir -p "$dest"
    echo "Sichere (Host-Ordner) $label ($fallback_dir) ..."
    find "$fallback_dir" -maxdepth 3 -type f | while IFS= read -r file; do
      local rel="${file#"$fallback_dir"/}"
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
    local count size
    count="$(find "$dest" -type f | wc -l | tr -d ' ')"
    size="$(du -sh "$dest" | cut -f1)"
    echo "Gesichert (Host): $label — $count Datei(en), $size"
    return 0
  fi

  echo "Übersprungen: $label (Container $container läuft nicht und $fallback_dir fehlt)"
}

backup_container_or_dir "schach" "schach" "${SCHACH_DATA:-/opt/stacks/schach/data}"
backup_container_or_dir "chat" "terfens-chat" "${CHAT_DATA:-/opt/stacks/chat/data}"
backup_container_or_dir "besirunner" "besi-super-run-mp" "${BESI_DATA:-/opt/stacks/besirunner/data}"
backup_container_or_dir "guessr" "terfens-guessr-api" "${GUESSR_DATA:-/opt/stacks/guessr/data}"
backup_container_or_dir "odyssey9" "odyssey9" "${ODYSSEY_DATA:-$HOME/2011-Jupiter-incitend/data}"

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
