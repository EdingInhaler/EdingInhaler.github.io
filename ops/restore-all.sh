#!/usr/bin/env bash
set -euo pipefail

# Terfens 1-Klick-Restore-Skript
# Stellt Daten aus einem terfens-backup-*.tar.gz Archiv wieder in die Docker-Container her.
# Nutzung:
#   ops/restore-all.sh [ARCHIV.tar.gz] [--service <schach|chat|besirunner|guessr|odyssey9>] [--dry-run] [--yes]

BACKUP_DIR="${BACKUP_DIR:-$HOME/terfens-backups}"
ARCHIVE=""
ONLY_SERVICE=""
DRY_RUN=0
ASSUME_YES=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --service)
      if [ "$#" -lt 2 ]; then
        echo "Fehler: --service benötigt einen Namen (schach|chat|besirunner|guessr|odyssey9)." >&2
        exit 1
      fi
      ONLY_SERVICE="$2"
      shift 2
      ;;
    --service=*)
      ONLY_SERVICE="${1#*=}"
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --yes|-y)
      ASSUME_YES=1
      shift
      ;;
    --help|-h)
      echo "Nutzung: $0 [ARCHIV.tar.gz] [--service <schach|chat|besirunner|guessr|odyssey9>] [--dry-run] [--yes]"
      exit 0
      ;;
    -*)
      echo "Unbekannte Option: $1" >&2
      exit 1
      ;;
    *)
      if [ -z "$ARCHIVE" ]; then
        ARCHIVE="$1"
      else
        echo "Fehler: Zu viele Positionsargumente ($1)." >&2
        exit 1
      fi
      shift
      ;;
  esac
done

if [ -z "$ARCHIVE" ]; then
  ARCHIVE="$(ls -1t "$BACKUP_DIR"/terfens-backup-*.tar.gz 2>/dev/null | head -n 1 || true)"
fi

if [ -z "$ARCHIVE" ] || [ ! -f "$ARCHIVE" ]; then
  echo "Fehler: Kein Backup-Archiv gefunden (gesucht in $BACKUP_DIR)." >&2
  exit 1
fi

container_for() {
  case "$1" in
    schach) echo "schach" ;;
    chat) echo "terfens-chat" ;;
    besirunner) echo "besi-super-run-mp" ;;
    guessr) echo "terfens-guessr-api" ;;
    odyssey9) echo "odyssey9" ;;
    *) echo "" ;;
  esac
}

if [ -n "$ONLY_SERVICE" ] && [ -z "$(container_for "$ONLY_SERVICE")" ]; then
  echo "Fehler: Unbekannter Service '$ONLY_SERVICE' (erlaubt: schach, chat, besirunner, guessr, odyssey9)." >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo "Entpacke Backup: $ARCHIVE"
tar -xzf "$ARCHIVE" -C "$TMP_DIR"

SERVICES=("schach" "chat" "besirunner" "guessr" "odyssey9")
TO_RESTORE=()

echo ""
echo "=== Gefundene Sicherungen ==="
for svc in "${SERVICES[@]}"; do
  if [ -n "$ONLY_SERVICE" ] && [ "$svc" != "$ONLY_SERVICE" ]; then
    continue
  fi
  src="$TMP_DIR/$svc"
  if [ ! -d "$src" ]; then
    continue
  fi
  count="$(find "$src" -type f | wc -l | tr -d ' ')"
  if [ "$count" -eq 0 ]; then
    echo "- $svc: 0 Dateien (übersprungen)"
    continue
  fi
  size="$(du -sh "$src" | cut -f1)"
  container="$(container_for "$svc")"
  echo "- $svc -> Container '$container' ($count Datei(en), $size)"
  TO_RESTORE+=("$svc")
done

if [ "${#TO_RESTORE[@]}" -eq 0 ]; then
  echo "Keine passenden Backup-Daten zum Wiederherstellen gefunden."
  exit 0
fi

if [ "$DRY_RUN" -eq 1 ]; then
  echo ""
  echo "[Dry-Run] Keine Container wurden gestoppt oder verändert."
  exit 0
fi

if [ "$ASSUME_YES" -ne 1 ]; then
  echo ""
  read -r -p "Ausgewählte Container stoppen und Daten überschreiben? [y/N] " answer
  case "$answer" in
    y|Y|j|J|yes|YES) ;;
    *)
      echo "Abgebrochen."
      exit 0
      ;;
  esac
fi

for svc in "${TO_RESTORE[@]}"; do
  container="$(container_for "$svc")"
  src="$TMP_DIR/$svc"
  echo ""
  echo "=== Wiederherstellung: $svc ($container) ==="
  if ! docker ps -a --format '{{.Names}}' | grep -qx "$container"; then
    echo "WARNUNG: Container '$container' existiert nicht (übersprungen)."
    continue
  fi
  was_running=0
  if docker ps --format '{{.Names}}' | grep -qx "$container"; then
    was_running=1
    docker stop "$container" >/dev/null
  fi
  if docker cp "$src/." "$container:/app/data/" 2>/dev/null || docker cp "$src/." "$container:/data/" 2>/dev/null; then
    echo "Daten kopiert nach '$container'."
  else
    echo "FEHLER: Konnte Daten nicht in '$container' kopieren." >&2
    if [ "$was_running" -eq 1 ]; then
      docker start "$container" >/dev/null || true
    fi
    exit 1
  fi
  if [ "$was_running" -eq 1 ]; then
    docker start "$container" >/dev/null
    echo "Container '$container' wieder gestartet."
  fi
done

echo ""
echo "=== Container-Status ==="
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo ""
echo "Restore abgeschlossen!"
