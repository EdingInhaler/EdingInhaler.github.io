# Smart Sleep Proxy für `*.terfens.me` Homelab-Dienste

Ersetzt die rohe Cloudflare-Fehlerseite **`HTTP 530`**, wenn `johannesserver` ausgeschaltet ist:

- **Browser-Anfragen (HTML):** Zeigt eine schnelle, gebrandete `terfens.me`-Schlafseite (Dark/Light) mit **„Server einschalten anfragen“**-Button (angebunden an `https://terfens.me/api/wake`, 3/Std.-Limit) und automatischem Reconnect-Check alle 15 Sekunden.
- **API-/WebSocket-Anfragen (`/api/*`, `/socket.io/*`, JSON):** Liefert sauber `503 Service Unavailable` mit `{ "ok": false, "offline": true, "service": "..." }`.
- **Stealth:** Gibt niemals interne Admin-Pfade oder versteckte Subdomains preis.

## Deployment in Cloudflare
1. **Workers & Pages → Create → Create Worker**: Name `terfens-sleep-proxy`.
2. Code aus [`worker.js`](./worker.js) einfügen und deployen.
3. Unter **terfens.me → Workers Routes** für jede öffentliche Homelab-Subdomain hinzufügen:
   - `chat.terfens.me/*` → `terfens-sleep-proxy`
   - `schach.terfens.me/*` → `terfens-sleep-proxy`
   - `besirunner.terfens.me/*` → `terfens-sleep-proxy`
   - `odyssey9.terfens.me/*` → `terfens-sleep-proxy`
   - `guessr-api.terfens.me/*` → `terfens-sleep-proxy`

## Tests
```bash
node --test workers/sleep-proxy/worker.test.mjs
```
