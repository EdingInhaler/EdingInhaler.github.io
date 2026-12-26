const SERVICE_LABELS = {
  "chat.terfens.me": "Terfens Chat",
  "schach.terfens.me": "Terfens Schach",
  "besirunner.terfens.me": "BESI Super Run",
  "odyssey9.terfens.me": "Odyssey 9",
  "guessr-api.terfens.me": "TerfensGuessr API"
};

const OFFLINE_STATUSES = new Set([502, 503, 504, 521, 522, 523, 524, 530]);
const DEFAULT_WAKE_URL = "https://terfens.me/api/wake";

const SLEEP_PAGE_CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "script-src 'unsafe-inline'",
  "connect-src 'self' https://terfens.me",
  "img-src data:",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'"
].join("; ");

function escapeHtml(raw) {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getServiceLabel(hostname) {
  const key = String(hostname || "").trim().toLowerCase();
  return SERVICE_LABELS[key] || "Terfens Homelab";
}

const ALLOWED_SUBDOMAIN_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.terfens\.me$/i;

function getAllowedCorsOrigin(request) {
  const origin = String(request.headers.get("Origin") || "").trim();
  if (!origin) return null;
  if (
    origin === "https://terfens.me" ||
    origin === "https://www.terfens.me" ||
    ALLOWED_SUBDOMAIN_ORIGIN_RE.test(origin)
  ) {
    return origin;
  }
  return null;
}

function isApiLikeRequest(request, url) {
  const path = url.pathname || "";
  if (
    path.startsWith("/api/") ||
    path.startsWith("/socket.io/") ||
    path === "/ws" ||
    path.startsWith("/ws/") ||
    path === "/healthz"
  ) {
    return true;
  }
  const upgrade = String(request.headers.get("Upgrade") || "").toLowerCase();
  if (upgrade === "websocket") {
    return true;
  }
  const accept = String(request.headers.get("Accept") || "").toLowerCase();
  if (accept.includes("application/json") && !accept.includes("text/html")) {
    return true;
  }
  return false;
}

function buildSleepHtml(serviceName, wakeUrl) {
  const safeName = escapeHtml(serviceName);
  const safeWakeUrl = escapeHtml(wakeUrl);

  return `<!doctype html>
<html lang="de-AT">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${safeName} ist gerade offline | terfens.me</title>
  <style>
    :root {
      color-scheme: dark light;
      --bg: #101311;
      --card: #171c19;
      --border: #2a332d;
      --text: #eef2ee;
      --muted: #aab5ac;
      --accent: #5cd390;
      --accent-dark: #226b44;
      --warm: #e0b262;
    }
    @media (prefers-color-scheme: light) {
      :root {
        --bg: #f4f7f5;
        --card: #ffffff;
        --border: #d5ded8;
        --text: #141c17;
        --muted: #4b5a50;
        --accent: #1d6b41;
        --accent-dark: #165433;
        --warm: #9a6510;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px 16px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--text);
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 28px 24px;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28);
      text-align: center;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--warm);
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 24px;
      line-height: 1.2;
    }
    p {
      margin: 0 0 20px;
      color: var(--muted);
      font-size: 15px;
      line-height: 1.5;
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    button, a.btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      border-radius: 12px;
      border: 1px solid transparent;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      padding: 10px 16px;
    }
    #wake-btn {
      background: var(--accent-dark);
      color: #ffffff;
    }
    #wake-btn:disabled {
      opacity: 0.65;
      cursor: default;
    }
    a.btn {
      background: transparent;
      border-color: var(--border);
      color: var(--text);
    }
    #wake-status {
      margin: 14px 0 0;
      font-size: 13px;
      color: var(--muted);
      min-height: 1.4em;
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge">&#9679; Server ausgeschaltet</div>
    <h1>${safeName} ist gerade offline</h1>
    <p>Der Terfens-Server ist momentan ausgeschaltet. Tippe auf den Button unten, um dem Betreiber eine kurze Benachrichtigung zu schicken – die Seite lädt automatisch neu, sobald der Server wieder läuft.</p>
    <div class="actions">
      <button type="button" id="wake-btn" data-wake-url="${safeWakeUrl}" data-service-name="${safeName}">Server einschalten anfragen</button>
      <a href="https://terfens.me/" class="btn">&larr; Zurück zu terfens.me</a>
    </div>
    <p id="wake-status" role="status" aria-live="polite">Prüft automatisch alle 15 Sekunden, ob der Dienst wieder online ist.</p>
  </main>
  <script>
    (function () {
      var btn = document.getElementById("wake-btn");
      var statusEl = document.getElementById("wake-status");
      var wakeUrl = btn.getAttribute("data-wake-url");
      var serviceName = btn.getAttribute("data-service-name") || "";

      btn.addEventListener("click", function () {
        btn.disabled = true;
        statusEl.textContent = "Anfrage wird gesendet…";
        fetch(wakeUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source: "sleep-proxy", service: serviceName })
        })
          .then(function (res) { return res.json().catch(function () { return {}; }).then(function (d) { return { ok: res.ok, status: res.status, data: d }; }); })
          .then(function (r) {
            if (r.ok && r.data && r.data.ok) {
              statusEl.textContent = "Benachrichtigung wurde gesendet! Die Seite lädt automatisch neu, sobald der Server startet.";
            } else if (r.status === 429) {
              statusEl.textContent = "Limit erreicht (max. 3 Anfragen pro Stunde). Bitte später erneut versuchen.";
            } else {
              statusEl.textContent = "Konnte Benachrichtigung gerade nicht senden. Bitte später erneut versuchen.";
              btn.disabled = false;
            }
          })
          .catch(function () {
            statusEl.textContent = "Verbindungsfehler beim Senden. Bitte später erneut versuchen.";
            btn.disabled = false;
          });
      });

      setInterval(function () {
        fetch(window.location.href, { method: "HEAD", cache: "no-store" })
          .then(function (res) {
            if (res.status < 500 && res.status !== 530) {
              window.location.reload();
            }
          })
          .catch(function () {});
      }, 15000);
    })();
  </script>
</body>
</html>`;
}

export function createSleepProxyHandler({ fetchFn = (...args) => fetch(...args) } = {}) {
  return async function handleSleepProxy(request, env = {}) {
    const url = new URL(request.url);
    const service = getServiceLabel(url.hostname);
    const wakeUrl = String(env?.WAKE_URL || DEFAULT_WAKE_URL).trim();

    let response;
    try {
      response = await fetchFn(request);
    } catch {
      response = null;
    }

    if (response && !OFFLINE_STATUSES.has(response.status)) {
      return response;
    }

    if (isApiLikeRequest(request, url)) {
      const corsOrigin = getAllowedCorsOrigin(request);
      const corsHeaders = corsOrigin
        ? {
            "Access-Control-Allow-Origin": corsOrigin,
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            Vary: "Origin",
            "Cross-Origin-Resource-Policy": "cross-origin"
          }
        : {
            Vary: "Origin",
            "Cross-Origin-Resource-Policy": "same-origin"
          };

      if (request.method === "OPTIONS" && corsOrigin) {
        return new Response(null, {
          status: 204,
          headers: {
            "Cache-Control": "no-store",
            ...corsHeaders
          }
        });
      }

      return new Response(
        JSON.stringify({
          ok: false,
          offline: true,
          service
        }),
        {
          status: 503,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "Retry-After": "15",
            "X-Content-Type-Options": "nosniff",
            "X-Robots-Tag": "noindex, nofollow",
            "Cross-Origin-Opener-Policy": "same-origin",
            "X-Permitted-Cross-Domain-Policies": "none",
            ...corsHeaders
          }
        }
      );
    }

    if (request.method === "HEAD") {
      return new Response(null, {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": "15",
          "X-Content-Type-Options": "nosniff",
          "X-Robots-Tag": "noindex, nofollow"
        }
      });
    }

    return new Response(buildSleepHtml(service, wakeUrl), {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": "15",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Permitted-Cross-Domain-Policies": "none",
        "Content-Security-Policy": SLEEP_PAGE_CSP
      }
    });
  };
}

const defaultHandler = createSleepProxyHandler();

export default {
  fetch(request, env) {
    return defaultHandler(request, env);
  }
};
