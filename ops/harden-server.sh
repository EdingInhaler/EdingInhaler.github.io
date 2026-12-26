#!/usr/bin/env bash
set -euo pipefail

# Idempotentes, aussperrsicheres Security-Hardening für den Terfens-Server (Ubuntu 26.04.1)
# Nutzung: sudo /opt/stacks/ops/harden-server.sh
# Optional: sudo /opt/stacks/ops/harden-server.sh --disable-password-ssh

if [[ "$(id -u)" -ne 0 ]]; then
  echo "[harden-server] Bitte mit sudo ausführen." >&2
  exit 1
fi

DISABLE_PASSWORD_SSH=false
if [[ "${1:-}" == "--disable-password-ssh" ]]; then
  DISABLE_PASSWORD_SSH=true
fi

echo "[1/6] Pakete prüfen (ufw, fail2ban, unattended-upgrades)..."
export DEBIAN_FRONTEND=noninteractive
NEED_PKGS=()
command -v ufw >/dev/null 2>&1 || NEED_PKGS+=("ufw")
command -v fail2ban-client >/dev/null 2>&1 || NEED_PKGS+=("fail2ban")
dpkg -s unattended-upgrades >/dev/null 2>&1 || NEED_PKGS+=("unattended-upgrades")
if [[ "${#NEED_PKGS[@]}" -gt 0 ]]; then
  apt-get update -qq
  apt-get install -y -qq "${NEED_PKGS[@]}"
fi

echo "[2/6] Firewall (UFW) absichern (SSH rate-limited + Tailscale erlaubt)..."
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
if ip link show tailscale0 >/dev/null 2>&1; then
  ufw allow in on tailscale0 >/dev/null
fi
ufw limit 22/tcp comment "Rate-limited SSH" >/dev/null
ufw --force enable >/dev/null

echo "[3/6] Fail2ban für SSH konfigurieren..."
mkdir -p /etc/fail2ban/jail.d
cat > /etc/fail2ban/jail.d/terfens-sshd.local <<'EOF'
[sshd]
enabled = true
backend = systemd
maxretry = 4
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban >/dev/null 2>&1 || true
systemctl restart fail2ban >/dev/null 2>&1 || true

echo "[4/6] SSH-Hardening konfigurieren (mit Syntax-Check & Fallback)..."
mkdir -p /etc/ssh/sshd_config.d
SSH_CONF="/etc/ssh/sshd_config.d/99-terfens-hardening.conf"
cat > "$SSH_CONF" <<'EOF'
PermitRootLogin no
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding no
PermitEmptyPasswords no
KbdInteractiveAuthentication no
DebianBanner no
ClientAliveInterval 300
ClientAliveCountMax 2
EOF

TARGET_USER="${SUDO_USER:-root}"
TARGET_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6 || echo "")"
if [[ "$DISABLE_PASSWORD_SSH" == "true" ]]; then
  if [[ -n "$TARGET_HOME" && -s "${TARGET_HOME}/.ssh/authorized_keys" ]]; then
    echo "PasswordAuthentication no" >> "$SSH_CONF"
    echo "[harden-server] PasswordAuthentication deaktiviert (authorized_keys vorhanden)."
  else
    echo "[harden-server] WARNUNG: --disable-password-ssh ignoriert, da ${TARGET_HOME}/.ssh/authorized_keys leer/fehlt (Lockout-Schutz)." >&2
  fi
fi

if sshd -t 2>/dev/null; then
  systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null || true
else
  echo "[harden-server] FEHLER: sshd -t fehlgeschlagen – entferne ${SSH_CONF} zum Schutz des SSH-Zugangs." >&2
  rm -f "$SSH_CONF"
  exit 1
fi

echo "[5/6] Kernel-Sysctl & automatische Sicherheitsupdates aktivieren..."
cat > /etc/sysctl.d/99-terfens-security.conf <<'EOF'
net.ipv4.tcp_syncookies = 1
net.ipv4.tcp_rfc1337 = 1
net.ipv4.icmp_echo_ignore_broadcasts = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv6.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
net.ipv6.conf.all.accept_source_route = 0
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.all.log_martians = 1
kernel.kptr_restrict = 2
kernel.dmesg_restrict = 1
kernel.yama.ptrace_scope = 1
fs.protected_hardlinks = 1
fs.protected_symlinks = 1
fs.suid_dumpable = 0
EOF
sysctl --system >/dev/null 2>&1 || true

cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
systemctl enable --now unattended-upgrades >/dev/null 2>&1 || true

echo "[6/6] Berechtigungen sensibler Dateien & Backup-Ordner sperren..."
for f in /opt/stacks/chat/.env /etc/terfens-ops.env /etc/cloudflared/config.yml; do
  if [[ -f "$f" ]]; then
    chmod 600 "$f"
  fi
done
for f in /etc/cloudflared/*.json; do
  if [[ -f "$f" ]]; then
    chmod 600 "$f"
  fi
done
if [[ -d /opt/backups/terfens-all ]]; then
  chmod 700 /opt/backups/terfens-all
fi

echo ""
echo "=== SECURITY AUDIT ZUSAMMENFASSUNG ==="
ufw status | head -n 12 || true
echo "Fail2ban sshd: $(fail2ban-client status sshd 2>/dev/null | tr '\n' ' ' || echo 'nicht aktiv')"
echo "SSH PermitRootLogin: $(sshd -T 2>/dev/null | awk '/^permitrootlogin / {print $2}' || echo 'unbekannt')"
echo "SSH PasswordAuthentication: $(sshd -T 2>/dev/null | awk '/^passwordauthentication / {print $2}' || echo 'unbekannt')"
echo "Unattended-Upgrades: $(systemctl is-active unattended-upgrades 2>/dev/null || echo 'unbekannt')"
echo "Docker 0.0.0.0-Bindungen:"
docker ps --format '{{.Names}}: {{.Ports}}' | grep '0.0.0.0:' || echo "Keine 0.0.0.0-Bindungen (OK)"
echo "HARDENING_OK"
