#!/usr/bin/env bash
set -euo pipefail

# Automatischer Restore-Integritätstest für das neueste lokale Backup
# Nutzung: sudo /opt/stacks/ops/verify-backup.sh

if [[ -f /etc/terfens-ops.env ]]; then
  set -a
  # shellcheck source=/dev/null
  source /etc/terfens-ops.env
  set +a
fi

BACKUP_ROOT="${BACKUP_ROOT:-/opt/backups/terfens-all}"

notify_failure() {
  local msg="$1"
  echo "[verify-backup] FEHLER: $msg" >&2
  if [[ -n "${NTFY_TOPIC:-}" ]]; then
    curl -fsS -m 8 \
      -H "Title: Terfens Backup-Prüfung fehlgeschlagen" \
      -H "Priority: 4" \
      -d "$msg" \
      "https://ntfy.sh/${NTFY_TOPIC}" >/dev/null 2>&1 || true
  fi
}

trap 'notify_failure "Backup-Integritätsprüfung fehlgeschlagen (Zeile ${LINENO})."' ERR

LATEST_DIR="$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d | sort | tail -n 1)"
if [[ -z "$LATEST_DIR" ]]; then
  notify_failure "Kein Backup-Verzeichnis in ${BACKUP_ROOT} gefunden."
  exit 1
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "[verify-backup] Prüfe Backup: ${LATEST_DIR}"
ARCHIVE_COUNT=0
SQLITE_CHECKED=0

for archive in "${LATEST_DIR}"/*.tar.gz; do
  [[ -f "$archive" ]] || continue
  ARCHIVE_COUNT=$((ARCHIVE_COUNT + 1))
  echo "  - Teste Archiv: $(basename "$archive")"
  tar -tzf "$archive" >/dev/null

  DEST="${WORK_DIR}/$(basename "$archive" .tar.gz)"
  mkdir -p "$DEST"
  tar -xzf "$archive" -C "$DEST"

  # Prüfe enthaltene SQLite-Datenbanken via node:sqlite (Node 22)
  if command -v node >/dev/null 2>&1; then
    while IFS= read -r -d '' dbfile; do
      echo "    -> PRAGMA integrity_check: $(basename "$dbfile")"
      node -e "
        const { DatabaseSync } = require('node:sqlite');
        const db = new DatabaseSync(process.argv[1], { readOnly: true });
        const row = db.prepare('PRAGMA integrity_check').get();
        db.close();
        const ok = row && Object.values(row)[0];
        if (ok !== 'ok') { console.error('Corrupt DB:', process.argv[1], ok); process.exit(1); }
      " "$dbfile"
      SQLITE_CHECKED=$((SQLITE_CHECKED + 1))
    done < <(find "$DEST" -maxdepth 2 -type f \( -name "chat.sqlite" -o -name "schach.sqlite" -o -name ".backup-*.sqlite" \) -print0)
  fi
done

if [[ "$ARCHIVE_COUNT" -eq 0 ]]; then
  notify_failure "Keine .tar.gz-Archive in ${LATEST_DIR} gefunden."
  exit 1
fi

echo "[verify-backup] OK: ${ARCHIVE_COUNT} Archive und ${SQLITE_CHECKED} SQLite-Datenbank(en) fehlerfrei geprüft!"
