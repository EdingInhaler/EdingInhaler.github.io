# Server-Wecker für `terfens.me` (Cloudflare Worker + ntfy)

Sendet beim Klick auf **„Server einschalten anfragen“** eine Push-Nachricht über **ntfy.sh** direkt auf dein Handy — auch dann, wenn `johannesserver` komplett ausgeschaltet ist.

- **Strenges globales Limit:** max. **3 Nachrichten pro Stunde** (für alle Besucher zusammen, gespeichert in Cloudflare KV).
- **Origin-Schutz:** erlaubt nur `POST` von `https://terfens.me` und `https://www.terfens.me`.
- **Datensparsam:** keine personenbezogenen Daten, kein Klartext-Topic im Frontend-Code.

## Einrichtung in 3 Schritten (ca. 2 Minuten)

### 1. Kostenlose `ntfy`-App am Handy installieren
1. Installiere **ntfy** (Google Play Store / Apple App Store, kostenlos & ohne Account).
2. Tippe auf **`+`** (Thema abonnieren) und gib ein **geheimes, langes Thema** ein (z. B. `terfens-wake-9f4k2m7q8x1p` — nicht erratbar!).
3. Erlaube Benachrichtigungen für **ntfy** in den Handy-Einstellungen.

### 2. Cloudflare Worker & KV anlegen
1. Öffne das Cloudflare-Dashboard → **Storage & Databases → KV** → **Create namespace**: Name **`WAKE_LIMIT`**.
2. Öffne **Workers & Pages → Create → Create Worker**: Name **`terfens-server-wake`**, dann **Deploy**.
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
2. Route: **`terfens.me/api/wake*`**
3. Worker: **`terfens-server-wake`** → **Save**.

## Tests lokal ausführen
```bash
node --test workers/server-wake/worker.test.mjs
```
