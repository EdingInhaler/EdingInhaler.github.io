#!/usr/bin/env bash
set -euo pipefail

# Terfens 1-Klick-Update-Skript
# Aktualisiert Schach, Chat, BESI Super Run und Odyssey9 und zeigt danach den Container-Status.

update_repo_stack() {
  local label="$1"
  local dir="$2"
  echo ""
  echo "=== $label ($dir) ==="
  if [ ! -d "$dir" ]; then
    echo "Übersprungen: Verzeichnis nicht gefunden."
    return 0
  fi
  if [ -d "$dir/.git" ]; then
    git -C "$dir" pull --ff-only || {
      echo "WARNUNG: git pull fehlgeschlagen in $dir (übersprungen)."
      return 0
    }
  else
    echo "Hinweis: Kein Git-Repo in $dir – baue bestehenden Stand neu."
  fi
  (cd "$dir" && docker compose up -d --build)
}

echo "Starte Terfens Gesamt-Update ..."

# 1. Terfens Schach (liegt in EdingInhaler.github.io/schach, Stack in /opt/stacks/schach)
SCHACH_REPO="${SCHACH_REPO:-$HOME/EdingInhaler.github.io}"
SCHACH_STACK="${SCHACH_STACK:-/opt/stacks/schach}"
echo ""
echo "=== Terfens Schach ($SCHACH_STACK) ==="
if [ -d "$SCHACH_REPO/schach" ] && [ -d "$SCHACH_STACK" ]; then
  git -C "$SCHACH_REPO" pull --ff-only
  sudo rsync -av --exclude='.env' --exclude='node_modules' "$SCHACH_REPO/schach/" "$SCHACH_STACK/"
  (cd "$SCHACH_STACK" && docker compose up -d --build)
else
  echo "Übersprungen: $SCHACH_REPO/schach oder $SCHACH_STACK nicht gefunden."
fi

# 2. Terfens Chat
update_repo_stack "Terfens Chat" "${CHAT_STACK:-/opt/stacks/chat}"

# 3. BESI Super Run
update_repo_stack "BESI Super Run" "${BESI_STACK:-/opt/stacks/besirunner}"

# 4. Odyssey9
update_repo_stack "Odyssey9" "${ODYSSEY_STACK:-$HOME/2011-Jupiter-incitend}"

# 5. TerfensGuessr (optional)
update_repo_stack "TerfensGuessr" "${GUESSR_STACK:-/opt/stacks/guessr}"

echo ""
echo "=== Container-Status ==="
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo ""
echo "Fertig! Alle vorhandenen Stacks wurden aktualisiert."
