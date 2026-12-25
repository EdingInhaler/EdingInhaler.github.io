#!/usr/bin/env bash
set -euo pipefail

# Interaktiver Einrichtungs-Assistent für ntfy.sh Push-Alerts & verschlüsseltes Offsite-Backup (age + rclone)
# Nutzung: sudo /opt/stacks/ops/setup-offsite-alerts.sh

if [[ "$(id -u)" -ne 0 ]]; then
  echo "[setup-offsite-alerts] Bitte mit sudo ausführen." >&2
  exit 1
fi

ENV_FILE="/etc/terfens-ops.env"

echo "=== Terfens Ops: Push-Alerts & Offsite-Backup einrichten ==="
echo ""

# 1. Optional fehlende Pakete prüfen
read -r -p "Fehlende Pakete (age, rclone) installieren, falls nötig? [j/N]: " INSTALL_DEPS
if [[ "${INSTALL_DEPS,,}" == "j" || "${INSTALL_DEPS,,}" == "y" ]]; then
  export DEBIAN_FRONTEND=noninteractive
  NEED=()
  command -v age >/dev/null 2>&1 || NEED+=("age")
  command -v rclone >/dev/null 2>&1 || NEED+=("rclone")
  if [[ "${#NEED[@]}" -gt 0 ]]; then
    apt-get update -qq
    apt-get install -y -qq "${NEED[@]}"
  fi
fi

# 2. ntfy.sh Topic abfragen
read -r -p "ntfy.sh Topic (leer lassen zum Überspringen): " NTFY_TOPIC

# 3. age Public Key einrichten / neu erzeugen
AGE_RECIPIENT=""
read -r -p "Neues age-Schlüsselpaar für Backup-Verschlüsselung erzeugen? [j/N]: " GEN_AGE
if [[ "${GEN_AGE,,}" == "j" || "${GEN_AGE,,}" == "y" ]]; then
  if ! command -v age-keygen >/dev/null 2>&1; then
    echo "[setup-offsite-alerts] age-keygen nicht installiert – überspringe." >&2
  else
    TMP_DIR="$(mktemp -d)"
    chmod 700 "$TMP_DIR"
    TMP_KEY="${TMP_DIR}/age-key.txt"
    age-keygen -o "$TMP_KEY" 2>/dev/null
    AGE_RECIPIENT="$(grep -o 'age1[a-z0-9]*' "$TMP_KEY" | head -n 1)"
    echo ""
    echo "================================================================"
    echo "WICHTIG: Sichere diesen PRIVATE KEY sofort offline (z. B. Tresor)!"
    echo "Er wird NICHT auf dem Server gespeichert:"
    echo "----------------------------------------------------------------"
    cat "$TMP_KEY"
    echo "================================================================"
    echo ""
    shred -u "$TMP_KEY" 2>/dev/null || rm -f "$TMP_KEY"
    rmdir "$TMP_DIR" 2>/dev/null || true
  fi
else
  read -r -p "Vorhandener age Public Key (age1..., leer lassen zum Überspringen): " AGE_RECIPIENT
fi

# 4. rclone Remote abfragen
read -r -p "rclone Remote-Ziel (z. B. gdrive:terfens-backups, leer lassen zum Überspringen): " RCLONE_REMOTE

# 5. /etc/terfens-ops.env sicher schreiben (chmod 600)
umask 077
{
  echo "# Automatisch erstellt am $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  [[ -n "$NTFY_TOPIC" ]] && printf 'NTFY_TOPIC=%q\n' "$NTFY_TOPIC"
  [[ -n "$AGE_RECIPIENT" ]] && printf 'AGE_RECIPIENT=%q\n' "$AGE_RECIPIENT"
  [[ -n "$RCLONE_REMOTE" ]] && printf 'RCLONE_REMOTE=%q\n' "$RCLONE_REMOTE"
} > "$ENV_FILE"
chown root:root "$ENV_FILE"
chmod 600 "$ENV_FILE"
echo "[setup-offsite-alerts] Gespeichert: ${ENV_FILE} (chmod 600)"

# 6. Test-Push senden
if [[ -n "$NTFY_TOPIC" ]]; then
  if curl -fsS -m 10 \
    -H "Title: Terfens Ops Alert Test" \
    -H "Priority: 3" \
    -d "Watchdog- & Backup-Benachrichtigungen sind jetzt aktiv." \
    "https://ntfy.sh/${NTFY_TOPIC}" >/dev/null 2>&1; then
    echo "[setup-offsite-alerts] Test-Push erfolgreich an ntfy.sh/${NTFY_TOPIC} gesendet!"
  else
    echo "[setup-offsite-alerts] WARNUNG: Test-Push fehlgeschlagen – Topic/Netzwerk prüfen." >&2
  fi
fi

echo "SETUP_OK"
