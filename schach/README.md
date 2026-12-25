# Terfens Schach (`https://schach.terfens.me`)

Vollwertige Online-Schachplattform im Stil von **Chess.com** mit:
- **100 % kostenloser & unbegrenzter Game Review** (echtes **Stockfish 19 WASM** lokal im Browser Web Worker, MultiPV=2, 0 % Server-CPU-Last, kein COOP/COEP nötig)
- **Allen 10 originalen Zug-Klassifizierungen** (Brillant `!!`, Großartig `!`, Bester Zug `★`, Exzellent, Gut, Buchzug, Ungenauigkeit `?!`, Fehler `?`, Verpasster Gewinn `✕`, Patzer `??`)
- **CAPS-Genauigkeit (%)**, **Game Rating**, **Coach-Sprechblase** (*Folge zeigen*, *Nochmal versuchen*, *Bester Zug*), **SVG-Bewertungsgraph** & **Phasen-Bewertung**
- **8 lokalen Bots** (~250–2350 Elo), **120+ verifizierten Taktik-Aufgaben**, **Online-Multiplayer** mit Premoves, Zuschauermodus (`?watch=<roomId>`), Chat & **SQLite-Persistenz** (`node:sqlite`, Elo getrennt nach Bullet/Blitz/Rapid, Top-20-Rangliste, Partien-Archiv)

---

## Lokale Entwicklung & Tests

```bash
cd schach
npm install
npm run build
npm test
npm run dev
```

---

## Docker-Deployment auf `johannesserver` (`/opt/stacks/schach/`)

### 1. Stack hochladen & starten

```bash
sudo mkdir -p /opt/stacks/schach
sudo tar -xzf /tmp/schach-server.tar.gz -C /opt/stacks/schach
cd /opt/stacks/schach
docker compose up -d --build
docker compose ps
curl -s http://127.0.0.1:3050/api/health
```

Erwartete Antwort:
```json
{"status":"ok","dbOk":true,"activeRooms":0,"uptimeSec":...}
```

### 2. Cloudflare Tunnel (`schach.terfens.me -> http://127.0.0.1:3050`)

In `/etc/cloudflared/config.yml` (vor dem Catch-All `http_status:404`) ergänzen:

```yaml
  - hostname: schach.terfens.me
    service: http://127.0.0.1:3050
```

Danach DNS-Route setzen und Tunnel neu laden:

```bash
cloudflared tunnel route dns <TUNNEL_NAME> schach.terfens.me
sudo systemctl restart cloudflared
```

### 3. Backup-Ergänzung (`/usr/local/sbin/johannesserver-backup.sh`)

```bash
# Terfens Schach SQLite-Backup (konsistent via SQLite backup API / Volume-Kopie)
docker run --rm \
  -v schach_schach_data:/data:ro \
  -v "$BACKUP_DIR":/backup \
  alpine sh -c 'cp /data/schach.sqlite* /backup/ 2>/dev/null || true'
```

### 4. Homepage-Dashboard (`services.yaml`)

```yaml
    - Terfens Schach:
        href: https://schach.terfens.me
        description: Online-Schach & lokale Stockfish-WASM Game Review
        icon: mdi-chess-knight
        siteMonitor: https://schach.terfens.me/api/health
```

### 5. Uptime-Kuma-Monitor

- **Typ:** HTTP(s) – Keyword
- **URL:** `https://schach.terfens.me/api/health`
- **Keyword:** `"dbOk":true`
- **Intervall:** `60 s`
