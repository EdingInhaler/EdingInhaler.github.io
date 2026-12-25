#!/usr/bin/env bash
set -euo pipefail

# Watchdog für johannesserver: prüft Docker-Container, SSD-Belegung & Backup-Alter
# Konfiguration in /etc/terfens-ops.env (NTFY_TOPIC=...)
if [[ -f /etc/terfens-ops.env ]]; then
  set -a
  # shellcheck source=/dev/null
  source /etc/terfens-ops.env
  set +a
fi

STATE_FILE="/tmp/terfens-watchdog.last_alert"
BACKUP_MARKER="${BACKUP_ROOT:-/opt/backups/terfens-all}/.last_success"
DISK_THRESHOLD="${DISK_THRESHOLD:-85}"
MAX_BACKUP_AGE_HOURS="${MAX_BACKUP_AGE_HOURS:-30}"
CONTAINERS=("terfens-chat" "schach" "besi-super-run-mp" "terfens-guessr-api")

ISSUES=()

# 1. Container-Status & Healthcheck
for c in "${CONTAINERS[@]}"; do
  if ! docker ps -a --format '{{.Names}}' | grep -qx "$c"; then
    continue
  fi
  status="$(docker inspect -f '{{.State.Status}}' "$c" 2>/dev/null || echo unknown)"
  health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$c" 2>/dev/null || echo none)"
  if [[ "$status" != "running" ]]; then
    ISSUES+=("Container ${c} läuft nicht (Status: ${status})")
  elif [[ "$health" == "unhealthy" ]]; then
    ISSUES+=("Container ${c} ist unhealthy")
  fi
done

# 2. SSD-Belegung prüfen
disk_pct="$(df -P / | awk 'NR==2 { gsub(/%/, "", $5); print $5 }')"
if [[ -n "$disk_pct" && "$disk_pct" -ge "$DISK_THRESHOLD" ]]; then
  ISSUES+=("SSD-Belegung hoch: ${disk_pct}% (Grenze: ${DISK_THRESHOLD}%)")
fi

# 3. Backup-Aktualität prüfen (nur wenn Verzeichnis existiert)
if [[ -f "$BACKUP_MARKER" ]]; then
  marker_age_sec="$(( $(date +%s) - $(stat -c %Y "$BACKUP_MARKER") ))"
  max_age_sec="$(( MAX_BACKUP_AGE_HOURS * 3600 ))"
  if [[ "$marker_age_sec" -gt "$max_age_sec" ]]; then
    age_h="$(( marker_age_sec / 3600 ))"
    ISSUES+=("Letztes Backup ist ${age_h} Std. alt (Grenze: ${MAX_BACKUP_AGE_HOURS} Std.)")
  fi
fi

if [[ "${#ISSUES[@]}" -eq 0 ]]; then
  rm -f "$STATE_FILE"
  exit 0
fi

MSG="$(printf '%s\n' "${ISSUES[@]}")"
echo "[watchdog] Probleme erkannt:" >&2
echo "$MSG" >&2

# Deduplizierung: maximal 1 Alert pro 2 Stunden für identische Meldung
NOW_SEC="$(date +%s)"
SIG="$(printf '%s' "$MSG" | sha256sum | awk '{print $1}')"
if [[ -f "$STATE_FILE" ]]; then
  read -r prev_ts prev_sig < "$STATE_FILE" || true
  if [[ "${prev_sig:-}" == "$SIG" && $(( NOW_SEC - ${prev_ts:-0} )) -lt 7200 ]]; then
    exit 0
  fi
fi
printf '%s %s\n' "$NOW_SEC" "$SIG" > "$STATE_FILE"

if [[ -n "${NTFY_TOPIC:-}" ]]; then
  curl -fsS -m 8 \
    -H "Title: johannesserver Watchdog Warnung" \
    -H "Priority: 4" \
    -d "$MSG" \
    "https://ntfy.sh/${NTFY_TOPIC}" >/dev/null 2>&1 || true
fi
