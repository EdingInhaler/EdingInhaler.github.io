export const MAX_REQUESTS_PER_HOUR = 3;
export const WINDOW_MS = 60 * 60 * 1000;
export const KV_KEY = "global-wake-timestamps-v1";
const TOPIC_RE = /^[A-Za-z0-9_-]{8,64}$/;
const DEFAULT_ALLOWED_ORIGINS = new Set([
  "https://terfens.me",
  "https://www.terfens.me",
  "https://chat.terfens.me",
  "https://schach.terfens.me",
  "https://besirunner.terfens.me",
  "https://odyssey9.terfens.me",
  "https://guessr-api.terfens.me"
]);

function getAllowedOrigins(env) {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS);
  const extra = String(env?.ALLOWED_ORIGIN || "").trim();
  if (extra) {
    for (const part of extra.split(",")) {
      const origin = part.trim();
      if (origin) allowed.add(origin);
    }
  }
  return allowed;
}

function buildCorsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(payload, status, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      ...extraHeaders
    }
  });
}

function pruneTimestamps(rawList, now) {
  if (!Array.isArray(rawList)) return [];
  const cutoff = now - WINDOW_MS;
  return rawList
    .map((val) => Number(val))
    .filter((ts) => Number.isFinite(ts) && ts > cutoff && ts <= now + 60_000)
    .sort((a, b) => a - b);
}

function formatViennaTime(nowMs) {
  try {
    return new Intl.DateTimeFormat("de-AT", {
      timeZone: "Europe/Vienna",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(nowMs));
  } catch (_) {
    const d = new Date(nowMs);
    const hh = String(d.getUTCHours()).padStart(2, "0");
    const mm = String(d.getUTCMinutes()).padStart(2, "0");
    return `${hh}:${mm} UTC`;
  }
}

export function createWakeHandler({ nowFn = () => Date.now(), fetchFn = (...args) => fetch(...args) } = {}) {
  let memoryTimestamps = [];

  async function readTimestamps(env, now) {
    if (env?.WAKE_LIMIT && typeof env.WAKE_LIMIT.get === "function") {
      try {
        const raw = await env.WAKE_LIMIT.get(KV_KEY, "json");
        return pruneTimestamps(raw, now);
      } catch (_) {
        // Fallback to in-memory window if KV read fails
      }
    }
    memoryTimestamps = pruneTimestamps(memoryTimestamps, now);
    return [...memoryTimestamps];
  }

  async function writeTimestamps(env, timestamps) {
    memoryTimestamps = [...timestamps];
    if (env?.WAKE_LIMIT && typeof env.WAKE_LIMIT.put === "function") {
      try {
        await env.WAKE_LIMIT.put(KV_KEY, JSON.stringify(timestamps), {
          expirationTtl: Math.ceil(WINDOW_MS / 1000)
        });
      } catch (_) {
        // Keep in-memory timestamps if KV write temporarily fails
      }
    }
  }

  return async function handleWakeRequest(request, env = {}) {
    const origin = String(request.headers.get("Origin") || "").trim();
    const allowedOrigins = getAllowedOrigins(env);
    const isAllowedOrigin = origin !== "" && allowedOrigins.has(origin);
    const corsHeaders = isAllowedOrigin ? buildCorsHeaders(origin) : { Vary: "Origin" };

    if (request.method === "OPTIONS") {
      if (!isAllowedOrigin) {
        return jsonResponse({ ok: false, error: "forbidden_origin" }, 403, corsHeaders);
      }
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return jsonResponse(
        { ok: false, error: "method_not_allowed" },
        405,
        { ...corsHeaders, Allow: "POST, OPTIONS" }
      );
    }

    if (!isAllowedOrigin) {
      return jsonResponse({ ok: false, error: "forbidden_origin" }, 403, corsHeaders);
    }

    const topic = String(env?.NTFY_TOPIC || "").trim();
    if (!TOPIC_RE.test(topic)) {
      return jsonResponse({ ok: false, error: "not_configured" }, 503, corsHeaders);
    }

    const now = nowFn();
    const timestamps = await readTimestamps(env, now);

    if (timestamps.length >= MAX_REQUESTS_PER_HOUR) {
      const retryAfterSeconds = Math.max(1, Math.ceil((timestamps[0] + WINDOW_MS - now) / 1000));
      return jsonResponse(
        {
          ok: false,
          error: "rate_limited",
          limit: MAX_REQUESTS_PER_HOUR,
          remaining: 0,
          retryAfterSeconds
        },
        429,
        { ...corsHeaders, "Retry-After": String(retryAfterSeconds) }
      );
    }

    const ALLOWED_SOURCES = new Set(["live-offline", "projects", "sleep-proxy", "guessr-offline"]);
    const ALLOWED_SERVICES = new Set([
      "Terfens Chat",
      "Terfens Schach",
      "BESI Super Run",
      "Odyssey 9",
      "TerfensGuessr API"
    ]);
    let source = "projects";
    let service = "";
    try {
      const bodyText = await request.text();
      if (bodyText && bodyText.length <= 256) {
        const parsed = JSON.parse(bodyText);
        if (ALLOWED_SOURCES.has(parsed?.source)) {
          source = parsed.source;
        }
        if (ALLOWED_SERVICES.has(parsed?.service)) {
          service = parsed.service;
        }
      }
    } catch (_) {
      // Ignore malformed/empty optional body
    }

    const usedCount = timestamps.length + 1;
    const timeStr = formatViennaTime(now);
    const serviceHint = service ? ` für ${service}` : "";
    const contextHint =
      source === "live-offline"
        ? " (Live-Status zeigte offline)"
        : source === "guessr-offline"
          ? " (TerfensGuessr Online-Modus offline)"
          : source === "sleep-proxy"
            ? serviceHint
            : "";
    const message =
      `Jemand auf terfens.me möchte spielen und bittet dich, deinen Terfens-Server einzuschalten` +
      `${contextHint} (${timeStr} Uhr, ${usedCount}/${MAX_REQUESTS_PER_HOUR} diese Stunde).`;

    const ntfyHeaders = {
      Title: "Terfens-Server einschalten!",
      Priority: "4",
      Tags: "electric_plug,computer",
      Click: "https://terfens.me/#projekte",
      "Content-Type": "text/plain; charset=utf-8"
    };
    const ntfyToken = String(env?.NTFY_TOKEN || "").trim();
    if (ntfyToken) {
      ntfyHeaders.Authorization = `Bearer ${ntfyToken}`;
    }

    let upstreamRes;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      upstreamRes = await fetchFn(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        signal: controller.signal,
        headers: ntfyHeaders,
        body: message
      });
    } catch (_) {
      return jsonResponse({ ok: false, error: "upstream_failed" }, 502, corsHeaders);
    } finally {
      clearTimeout(timer);
    }

    if (!upstreamRes || !upstreamRes.ok) {
      return jsonResponse({ ok: false, error: "upstream_failed" }, 502, corsHeaders);
    }

    const updated = [...timestamps, now];
    await writeTimestamps(env, updated);

    const remaining = Math.max(0, MAX_REQUESTS_PER_HOUR - updated.length);
    const resetInSeconds = Math.max(1, Math.ceil((updated[0] + WINDOW_MS - now) / 1000));

    return jsonResponse(
      {
        ok: true,
        limit: MAX_REQUESTS_PER_HOUR,
        used: updated.length,
        remaining,
        resetInSeconds
      },
      200,
      corsHeaders
    );
  };
}

const defaultHandler = createWakeHandler();

export default {
  fetch: defaultHandler
};
