# Server-Wecker für `terfens.me` (Cloudflare Worker + ntfy)

Sendet beim Klick auf **„Server einschalten anfragen“** eine Push-Nachricht über **ntfy.sh** direkt auf dein Handy — auch dann, wenn dein Terfens-Server komplett ausgeschaltet ist.

- **Strenges globales Limit:** max. **3 Nachrichten pro Stunde** (für alle Besucher zusammen, gespeichert in Cloudflare KV).
- **Origin-Schutz:** erlaubt nur `POST` von `https://terfens.me`, `https://www.terfens.me`, `https://chat.terfens.me`, `https://schach.terfens.me`, `https://besirunner.terfens.me`, `https://odyssey9.terfens.me` und `https://guessr-api.terfens.me`.
- **Datensparsam:** keine personenbezogenen Daten, kein Klartext-Topic im Frontend-Code.

## Einrichtung in 3 Schritten (ca. 2 Minuten)

### 1. Kostenlose `ntfy`-App am Handy installieren
1. Installiere **ntfy** (Google Play Store / Apple App Store, kostenlos & ohne Account).
2. Tippe auf **`+`** (Thema abonnieren) und gib ein **geheimes, langes Thema** ein (z. B. `terfens-wake-9f4k2m7q8x1p` — nicht erratbar!).
3. Erlaube Benachrichtigungen für **ntfy** in den Handy-Einstellungen.

### 2. Cloudflare Worker & KV anlegen
1. Öffne das Cloudflare-Dashboard → **Storage & Databases → KV** → **Create namespace**: Name **`WAKE_LIMIT`**.
2. Öffne **Workers & Pages → Create → Create Worker**: deployed wird er per GitHub Actions als **`odd-poetry-b95e`**.
3. Klicke auf **Edit code**, ersetze den gesamten Code durch [`worker.js`](./worker.js) und klicke **Deploy**.
4. Unter **Settings → Bindings → Add binding → KV namespace**:
   - Variable name: **`WAKE_LIMIT`**
   - KV namespace: **`WAKE_LIMIT`**
5. Unter **Settings → Variables and Secrets → Add**:
   - Type: **Secret**
   - Name: **`NTFY_TOPIC`**
   - Value: dein geheimes Thema aus Schritt 1 (z. B. `terfens-wake-9f4k2m7q8x1p`).

### 3. Route unter `terfens.me` verbinden
1. Öffne in Cloudflare deine Domain **`terfens.me` → Workers Routes → Add route**.
2. Routen: **`terfens.me/api/wake*`** und **`www.terfens.me/api/wake*`**
3. Worker: **`odd-poetry-b95e`** → **Save**.

## GitHub Actions Auto-Deploy (`WAKE_LIMIT_KV_ID`)
Der Workflow `.github/workflows/deploy-server-wake.yml` läuft automatisch bei Änderungen unter `workers/server-wake/**` (und manuell per `workflow_dispatch`). Damit der bestehende `WAKE_LIMIT` KV-Speicher und das Secret `NTFY_TOPIC` erhalten bleiben, deployt Wrangler immer mit `--keep-vars`.

1. Im Cloudflare-Dashboard **Storage & Databases → Workers KV → `WAKE_LIMIT`** öffnen und die 32-stellige **Namespace ID** kopieren.
2. Im GitHub-Repository unter **Settings → Secrets and variables → Actions → New repository secret** anlegen:
   - Name: **`WAKE_LIMIT_KV_ID`**
   - Secret: die kopierte Namespace ID
3. Stelle sicher, dass zusätzlich **`CLOUDFLARE_API_TOKEN`** als Repository-Secret hinterlegt ist.

*(Solange `WAKE_LIMIT_KV_ID` beim Push fehlt, laufen alle Unit-Tests und der Deploy wird sauber mit einem Hinweis übersprungen.)*

## Tests lokal ausführen
```bash
node --test workers/server-wake/worker.test.mjs
```
