#!/usr/bin/env bash
set -euo pipefail

# Einheitliches Backup-Skript für alle Terfens Homelab Docker-Volumes
# Optional: Konfiguration in /etc/terfens-ops.env (NTFY_TOPIC, RCLONE_REMOTE, AGE_RECIPIENT)
if [[ -f /etc/terfens-ops.env ]]; then
  set -a
  # shellcheck source=/dev/null
  source /etc/terfens-ops.env
  set +a
fi

SERVER_LABEL="${SERVER_LABEL:-Terfens-Server}"
BACKUP_ROOT="${BACKUP_ROOT:-/opt/backups/terfens-all}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK_DIR="${BACKUP_ROOT}/${STAMP}"
mkdir -p "$WORK_DIR"
chmod 700 "$BACKUP_ROOT" "$WORK_DIR"

notify_failure() {
  local msg="$1"
  echo "[backup-all] FEHLER: $msg" >&2
  if [[ -n "${NTFY_TOPIC:-}" ]]; then
    curl -fsS -m 8 \
      -H "Title: ${SERVER_LABEL} Backup fehlgeschlagen" \
      -H "Priority: 4" \
      -d "$msg" \
      "https://ntfy.sh/${NTFY_TOPIC}" >/dev/null 2>&1 || true
  fi
}

trap 'notify_failure "Backup-Lauf ${STAMP} abgebrochen (Zeile ${LINENO})."' ERR

backup_volume() {
  local container="$1"
  local volume="$2"
  local sqlite_name="${3:-}"
  local out_tar="${WORK_DIR}/${volume}.tar.gz"

  if ! docker volume inspect "$volume" >/dev/null 2>&1; then
    local detected
    detected="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$container" 2>/dev/null || true)"
    if [[ -n "$detected" ]]; then
      volume="$detected"
      out_tar="${WORK_DIR}/${volume}.tar.gz"
    fi
  fi

  if ! docker volume inspect "$volume" >/dev/null 2>&1; then
    echo "[backup-all] Volume ${volume} nicht vorhanden – überspringe."
    return 0
  fi

  if [[ -n "$sqlite_name" ]] && docker ps --format '{{.Names}}' | grep -qx "$container"; then
    echo "[backup-all] Konsistenter SQLite-Snapshot für ${container} (${sqlite_name})..."
    docker exec "$container" node -e "
      const fs = require('node:fs');
      const path = '/app/data/${sqlite_name}';
      const tmp = '/app/data/.backup-${sqlite_name}';
      if (!fs.existsSync(path)) process.exit(0);
      try { fs.unlinkSync(tmp); } catch {}
      let BetterSqlite = null;
      try { BetterSqlite = require('better-sqlite3'); } catch {}
      if (BetterSqlite) {
        const db = new BetterSqlite(path, { readonly: true });
        db.backup(tmp).then(() => {
          const chk = new BetterSqlite(tmp, { readonly: true });
          const ok = chk.pragma('integrity_check', { simple: true });
          chk.close();
          db.close();
          if (ok !== 'ok') { console.error('integrity_check failed:', ok); process.exit(1); }
        }).catch((e) => { console.error(e); process.exit(1); });
      } else {
        const { DatabaseSync } = require('node:sqlite');
        const db = new DatabaseSync(path);
        db.exec('PRAGMA busy_timeout = 5000;');
        db.exec(\"VACUUM INTO '\" + tmp.replace(/'/g, \"''\") + \"'\");
        db.close();
        const chk = new DatabaseSync(tmp, { readOnly: true });
        const row = chk.prepare('PRAGMA integrity_check').get();
        chk.close();
        const ok = row && Object.values(row)[0];
        if (ok !== 'ok') { console.error('integrity_check failed:', ok); process.exit(1); }
      }
    "
    docker run --rm \
      -v "${volume}:/src:ro" \
      -v "${WORK_DIR}:/dst" \
      alpine:3.20 \
      tar -czf "/dst/${volume}.tar.gz" -C /src .
    docker exec "$container" rm -f "/app/data/.backup-${sqlite_name}" || true
  else
    echo "[backup-all] Archiviere Volume ${volume}..."
    docker run --rm \
      -v "${volume}:/src:ro" \
      -v "${WORK_DIR}:/dst" \
      alpine:3.20 \
      tar -czf "/dst/${volume}.tar.gz" -C /src .
  fi
  echo "[backup-all] OK: ${out_tar}"
}

backup_volume "terfens-chat" "chat_chat_data" "chat.sqlite"
backup_volume "schach" "schach_schach_data" "schach.sqlite"
backup_volume "besi-super-run-mp" "besirunner_besirunner_data" ""
backup_volume "terfens-guessr-api" "guessr-api_data" ""

# Optionales verschlüsseltes Offsite-Backup via age + rclone
if [[ -n "${AGE_RECIPIENT:-}" && -n "${RCLONE_REMOTE:-}" ]]; then
  if command -v age >/dev/null 2>&1 && command -v rclone >/dev/null 2>&1; then
    BUNDLE="${BACKUP_ROOT}/terfens-all-${STAMP}.tar.gz.age"
    tar -czf - -C "$BACKUP_ROOT" "$STAMP" | age -r "$AGE_RECIPIENT" -o "$BUNDLE"
    rclone copy "$BUNDLE" "${RCLONE_REMOTE%/}/"
    rm -f "$BUNDLE"
    echo "[backup-all] Offsite-Backup erfolgreich hochgeladen."
  else
    echo "[backup-all] WARNUNG: age oder rclone nicht installiert – überspringe Offsite-Upload." >&2
  fi
fi

# Lokale Aufbewahrung begrenzen
find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime "+${RETENTION_DAYS}" -exec rm -rf {} +
touch "${BACKUP_ROOT}/.last_success"
echo "[backup-all] Fertig: ${WORK_DIR}"
