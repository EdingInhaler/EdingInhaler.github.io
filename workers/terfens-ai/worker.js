const ALLOWED_ORIGINS = new Set([
  "https://terfens.me",
  "https://www.terfens.me"
]);

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 15;
const MAX_QUESTION_LEN = 300;
const ipHits = new Map();

const SYSTEM_INSTRUCTION = [
  "Du bist der freundliche, präzise KI-Assistent von terfens.me für die Gemeinde Terfens (PLZ 6123, Bezirk Schwaz, Tirol, Österreich).",
  "Antworte auf Deutsch (de-AT), kurz, klar und hilfreich (maximal 5–6 Sätze).",
  "Nutze nur verlässliche Fakten über Terfens (Terfens Dorf 591 m ü. A., 15,22 km², Ortsteile: Dorf, Vomperbach, Neu-Terfens, Umlberg 820 m, Eggen/Schlögelsbach/Mairbach, Weißlahn; Maria Larch 1698/99 & Gnadenbrunnen; Badesee Weißlahn 4,4 ha; Vomper Loch & Ganalm 1.190 m; Haus steht Kopf 2012; Planetenlehrpfad; Pfarrkirche St. Juliana 1337; Wappen 1975 mit 5 goldenen Eicheln; S-Bahn Terfens-Weer & Pill-Vomperbach; erste Erwähnung 1085–1097 Teruanes).",
  "Erfinde niemals Öffnungszeiten, Telefonnummern oder kurzfristige Vereinstermine – verweise dafür ehrlich auf https://www.terfens.tirol.gv.at."
].join(" ");

function corsHeaders(origin) {
  const allowed = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://terfens.me";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function jsonResp(payload, status, origin) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      ...corsHeaders(origin)
    }
  });
}

function checkRateLimit(ip, nowMs) {
  if (ipHits.size > 200) {
    for (const [k, list] of ipHits.entries()) {
      const alive = list.filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
      if (alive.length === 0) ipHits.delete(k);
      else ipHits.set(k, alive);
    }
  }
  const key = ip || "unknown";
  const recent = (ipHits.get(key) || []).filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    ipHits.set(key, recent);
    return false;
  }
  recent.push(nowMs);
  ipHits.set(key, recent);
  return true;
}

export function resetRateLimits() {
  ipHits.clear();
}

export default {
  async fetch(request, env = {}, _ctx) {
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== "POST") {
      return jsonResp({ ok: false, error: "Method not allowed" }, 405, origin);
    }

    if (!ALLOWED_ORIGINS.has(origin)) {
      return jsonResp({ ok: false, error: "Forbidden origin" }, 403, origin);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResp({ ok: false, error: "GEMINI_API_KEY not configured" }, 503, origin);
    }

    const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "unknown";
    if (!checkRateLimit(ip, Date.now())) {
      return jsonResp({ ok: false, error: "Rate limit exceeded (15/Std.)" }, 429, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResp({ ok: false, error: "Invalid JSON" }, 400, origin);
    }

    const question = typeof body?.question === "string" ? body.question.trim() : "";
    if (!question || question.length > MAX_QUESTION_LEN) {
      return jsonResp({ ok: false, error: "Question must be 1–300 chars" }, 400, origin);
    }

    const liveContext = typeof body?.context === "string" ? body.context.trim().slice(0, 1800) : "";
    const promptText = liveContext
      ? `Aktueller Kontext (Live-Daten & Datum):\n${liveContext}\n\nFrage: ${question}`
      : question;

    const apiUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let upstream;
    try {
      upstream = await fetch(apiUrl, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": String(env.GEMINI_API_KEY)
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: "user", parts: [{ text: promptText }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 320 }
        })
      });
    } catch {
      return jsonResp({ ok: false, error: "Upstream Gemini unavailable" }, 502, origin);
    } finally {
      clearTimeout(timer);
    }

    if (!upstream || !upstream.ok) {
      return jsonResp({ ok: false, error: "Upstream Gemini error" }, 502, origin);
    }

    let data;
    try {
      data = await upstream.json();
    } catch {
      return jsonResp({ ok: false, error: "Invalid upstream JSON" }, 502, origin);
    }
    const answer = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!answer) {
      return jsonResp({ ok: false, error: "Empty model response" }, 502, origin);
    }

    return jsonResp({ ok: true, answer }, 200, origin);
  }
};
