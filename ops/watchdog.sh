#!/usr/bin/env bash
set -euo pipefail

# Watchdog für den Terfens-Server: prüft Docker-Container, Cloudflare Tunnel, RAM, SSD & Backup-Alter
# Konfiguration in /etc/terfens-ops.env (NTFY_TOPIC=..., SERVER_LABEL=...)
if [[ -f /etc/terfens-ops.env ]]; then
  set -a
  # shellcheck source=/dev/null
  source /etc/terfens-ops.env
  set +a
fi

SERVER_LABEL="${SERVER_LABEL:-Terfens-Server}"
STATE_DIR="${STATE_DIR:-/var/lib/terfens-watchdog}"
if ! mkdir -p "$STATE_DIR" 2>/dev/null || [[ ! -w "$STATE_DIR" ]]; then
  STATE_DIR="/tmp/terfens-watchdog"
  mkdir -p "$STATE_DIR"
  chmod 700 "$STATE_DIR" 2>/dev/null || true
fi
STATE_FILE="${STATE_DIR}/last_alert"
BACKUP_MARKER="${BACKUP_ROOT:-/opt/backups/terfens-all}/.last_success"
DISK_THRESHOLD="${DISK_THRESHOLD:-85}"
RAM_THRESHOLD="${RAM_THRESHOLD:-90}"
MAX_BACKUP_AGE_HOURS="${MAX_BACKUP_AGE_HOURS:-30}"
CONTAINERS=("terfens-chat" "schach" "besi-super-run-mp" "terfens-guessr-api" "odyssey9")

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

# 4. Cloudflare Tunnel (cloudflared) prüfen (falls als systemd-Unit installiert)
if command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files cloudflared.service 2>/dev/null | grep -q cloudflared.service; then
  if ! systemctl is-active --quiet cloudflared; then
    ISSUES+=("Cloudflare Tunnel (cloudflared) ist nicht aktiv")
  fi
fi

# 5. RAM-Auslastung prüfen
if [[ -r /proc/meminfo ]]; then
  ram_pct="$(awk '
    /^MemTotal:/ { total = $2 }
    /^MemAvailable:/ { avail = $2 }
    END { if (total > 0 && avail >= 0) printf "%d", ((total - avail) * 100) / total }
  ' /proc/meminfo)"
  if [[ -n "$ram_pct" && "$ram_pct" -ge "$RAM_THRESHOLD" ]]; then
    ISSUES+=("RAM-Auslastung hoch: ${ram_pct}% (Limit ${RAM_THRESHOLD}%)")
  fi
fi

if [[ "${#ISSUES[@]}" -eq 0 ]]; then
  if [[ -f "$STATE_FILE" ]]; then
    rm -f "$STATE_FILE"
    if [[ -n "${NTFY_TOPIC:-}" ]]; then
      curl -fsS -m 8 \
        -H "Title: ${SERVER_LABEL} wieder OK" \
        -H "Priority: 3" \
        -H "Tags: white_check_mark" \
        -d "Alle Watchdog-Prüfungen (Container, Tunnel, RAM, SSD, Backups) sind wieder im grünen Bereich." \
        "https://ntfy.sh/${NTFY_TOPIC}" >/dev/null 2>&1 || true
    fi
  fi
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
    -H "Title: ${SERVER_LABEL} Watchdog Warnung" \
    -H "Priority: 4" \
    -d "$MSG" \
    "https://ntfy.sh/${NTFY_TOPIC}" >/dev/null 2>&1 || true
fi
