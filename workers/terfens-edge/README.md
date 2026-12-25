# Edge Security & Status Worker für `terfens.me`

Ergänzt die statische GitHub-Pages-Auslieferung von `terfens.me` um:

1. **HTTP-Security-Header** (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HTTP-CSP inkl. `frame-ancestors 'none'`) und entfernt `Access-Control-Allow-Origin: *` auf HTML-Seiten.
2. **First-Party-Geo (`GET /api/geo`)** direkt aus den Cloudflare-Edge-Metadaten (`request.cf`) ohne externe Drittanbieter-Abfragen.
3. **Gecachter Server-Status (`GET /api/status`)** mit 60-Sekunden-Cache für dezente `Online`/`Schläft`-Badges im Hub.

## Deployment in Cloudflare

### Option A: Per Terminal-Einzeiler (`wrangler`)
```bash
export CLOUDFLARE_API_TOKEN="DEIN_TOKEN"
mkdir -p /tmp/terfens-edge && cd /tmp/terfens-edge && \
curl -fsSL https://raw.githubusercontent.com/EdingInhaler/EdingInhaler.github.io/main/workers/terfens-edge/worker.js -o worker.js && \
curl -fsSL https://raw.githubusercontent.com/EdingInhaler/EdingInhaler.github.io/main/workers/terfens-edge/wrangler.toml -o wrangler.toml && \
npx -y wrangler@latest deploy
```

### Option B: Im Cloudflare-Dashboard
1. **Workers & Pages → Create → Create Worker**: Name `terfens-edge`.
2. Inhalt von [`worker.js`](./worker.js) einfügen und deployen.
3. Optional Environment Variable `HEALTH_URL` (Standard: `https://chat.terfens.me/api/health`).
4. Route unter **terfens.me → Workers Routes**:
   - `terfens.me/*` → `terfens-edge`
   - `www.terfens.me/*` → `terfens-edge`
   *(Spezifischere Route `terfens.me/api/wake*` bleibt auf `terfens-server-wake`.)*

## Tests
```bash
node --test workers/terfens-edge/worker.test.mjs
```
