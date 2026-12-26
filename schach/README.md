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

## Deployment (Docker & Reverse Proxy)

### 1. Stack starten

```bash
cd schach
cp .env.example .env
# ALLOWED_ORIGINS, DATA_DIR, MAX_ROOMS bei Bedarf anpassen
docker compose up -d --build
docker compose ps
curl -s http://127.0.0.1:3050/api/health
```

Erwartete Antwort:
```json
{"status":"ok","dbOk":true,"activeRooms":0,"uptimeSec":...}
```

### 2. Reverse Proxy / Tunnel

Den Hostname `schach.terfens.me` per Reverse Proxy oder Tunnel auf `http://127.0.0.1:3050` weiterleiten und WebSockets (`/socket.io/`) aktivieren.

### 3. SQLite-Backup

Das SQLite-Datenverzeichnis (`DATA_DIR` / Docker-Volume) regelmäßig mit einem konsistenten Backup sichern.

### 4. Healthcheck-Monitor

- **Typ:** HTTP(s) – Keyword
- **URL:** `https://schach.terfens.me/api/health`
- **Keyword:** `"dbOk":true`
- **Intervall:** `60 s`
