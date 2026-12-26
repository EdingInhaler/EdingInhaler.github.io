const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Permitted-Cross-Domain-Policies": "none"
};

export function buildHttpCsp(pathname = "/") {
  const p = String(pathname || "/").toLowerCase();
  if (p === "/guessr" || p === "/guessr.html") {
    return [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
      "connect-src 'self' https://guessr-api.terfens.me wss://guessr-api.terfens.me https://eeefwmlwddvsluioeneg.supabase.co https://ipwho.is https://ipapi.co https://api.bigdatacloud.net",
      "frame-src https://www.google.com https://maps.google.com",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join("; ");
  }
  if (p === "/zeitreise" || p === "/zeitreise.html" || p === "/quiz" || p === "/quiz.html" || p === "/events" || p === "/events.html") {
    return [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
      "connect-src 'self'",
      "frame-src 'none'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join("; ");
  }
  if (p === "/ki" || p === "/ki.html") {
    return [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:",
      "connect-src 'self' https://guessr-api.terfens.me",
      "frame-src 'none'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join("; ");
  }
  if (p === "/ausfluege" || p === "/ausfluege.html" || p === "/ortsteile" || p === "/ortsteile.html") {
    return [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
      "connect-src 'self' https://eeefwmlwddvsluioeneg.supabase.co https://ipwho.is https://ipapi.co https://api.bigdatacloud.net https://guessr-api.terfens.me",
      "frame-src 'none'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join("; ");
  }
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self' https://eeefwmlwddvsluioeneg.supabase.co https://ipwho.is https://ipapi.co https://api.bigdatacloud.net https://guessr-api.terfens.me https://chat.terfens.me https://schach.terfens.me https://besirunner.terfens.me",
    "frame-src https://www.openstreetmap.org",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join("; ");
}

const STATUS_CACHE_TTL_MS = 60_000;
const STATUS_TIMEOUT_MS = 3_000;
const DEFAULT_HEALTH_URL = "https://chat.terfens.me/api/health";

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...SECURITY_HEADERS,
      ...extraHeaders
    }
  });
}

const FINGERPRINT_HEADERS = [
  "Server",
  "X-Powered-By",
  "X-GitHub-Request-Id",
  "X-Served-By",
  "X-Cache",
  "X-Cache-Hits",
  "X-Timer",
  "Via"
];

export function applySecurityHeaders(response, pathname = "/") {
  const headers = new Headers(response.headers);
  for (const h of FINGERPRINT_HEADERS) {
    headers.delete(h);
  }
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  const p = String(pathname || "/").toLowerCase();
  const contentType = String(headers.get("Content-Type") || "").toLowerCase();
  if (contentType.includes("text/html")) {
    headers.delete("Access-Control-Allow-Origin");
    headers.set("Content-Security-Policy", buildHttpCsp(p));
  }
  if (p === "/admin" || p === "/admin.html") {
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export function createEdgeHandler({ nowFn = () => Date.now(), fetchFn = (...args) => fetch(...args) } = {}) {
  let statusCache = null;

  return async function handleEdgeRequest(request, env = {}) {
    const url = new URL(request.url);

    // First-party geo info derived directly from Cloudflare edge metadata (no third-party lookup)
    if (url.pathname === "/api/geo" && request.method === "GET") {
      const cf = request.cf || {};
      return jsonResponse(
        {
          ok: true,
          country: cf.country || null,
          region: cf.region || null,
          city: cf.city || null
        },
        200,
        { "Cache-Control": "private, no-store" }
      );
    }

    // Cached server health probe for hub online/sleep badges (1 bundled check per 60s)
    if (url.pathname === "/api/status" && request.method === "GET") {
      const now = nowFn();
      if (statusCache && now - statusCache.checkedAt < STATUS_CACHE_TTL_MS) {
        return jsonResponse(statusCache.payload, 200, {
          "Cache-Control": "public, max-age=60"
        });
      }

      const healthUrl = String(env?.HEALTH_URL || DEFAULT_HEALTH_URL).trim();
      let serverOnline = false;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), STATUS_TIMEOUT_MS);
      try {
        const res = await fetchFn(healthUrl, {
          method: "GET",
          signal: controller.signal,
          headers: { Accept: "application/json" }
        });
        serverOnline = Boolean(res && res.ok);
      } catch {
        serverOnline = false;
      } finally {
        clearTimeout(timer);
      }

      const payload = {
        ok: true,
        serverOnline,
        checkedAt: new Date(now).toISOString()
      };
      statusCache = { checkedAt: now, payload };

      return jsonResponse(payload, 200, {
        "Cache-Control": "public, max-age=60"
      });
    }

    const upstream = await fetchFn(request);
    return applySecurityHeaders(upstream, url.pathname);
  };
}

const defaultHandler = createEdgeHandler();

export default {
  fetch(request, env) {
    return defaultHandler(request, env);
  }
};
