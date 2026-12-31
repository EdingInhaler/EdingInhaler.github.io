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
  if (p === "/zeitreise" || p === "/zeitreise.html" || p === "/quiz" || p === "/quiz.html" || p === "/wort" || p === "/wort.html" || p === "/events" || p === "/events.html") {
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
    "connect-src 'self' https://eeefwmlwddvsluioeneg.supabase.co https://ipwho.is https://ipapi.co https://api.bigdatacloud.net https://guessr-api.terfens.me https://chat.terfens.me https://schach.terfens.me https://besirunner.terfens.me https://odyssey9.terfens.me",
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
const WEATHER_CACHE_TTL_MS = 300_000;
const WEB_SEARCH_CACHE_TTL_MS = 600_000;
const WEB_SEARCH_CACHE_MAX = 100;
const WEB_SEARCH_TIMEOUT_MS = 4_000;
const OPEN_METEO_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=47.3222&longitude=11.6423&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=Europe%2FVienna&forecast_days=3&forecast_hours=24";
const WIKI_USER_AGENT = "terfens-me-bot/1.0 (https://terfens.me)";

function cleanSearchQuery(raw) {
  const trimmed = String(raw || "")
    .trim()
    .replace(/[?!.,;:„“"'()[\]{}]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const stripped = trimmed
    .replace(
      /^(?:suche\s+(?:bitte\s+)?(?:im\s+internet|web|online|auf\s+wikipedia|bei\s+google)\s+(?:nach\s+)?|schau\s+(?:bitte\s+)?(?:im\s+internet|web|online)\s+(?:nach\s+)?|google\s+|wikipedia\s+|wer\s+ist\s+(?:der|die|das)?\s*|was\s+ist\s+(?:ein|eine|der|die|das)?\s*|wo\s+liegt\s+(?:der|die|das)?\s*|wie\s+hoch\s+ist\s+(?:der|die|das)?\s*|wie\s+gro(?:ß|ss)\s+ist\s+(?:der|die|das)?\s*|wie\s+viele\s+einwohner\s+hat\s+(?:der|die|das)?\s*|erzaehl\s+(?:mir\s+)?(?:etwas\s+)?(?:ueber|über|von)\s+|erzähl\s+(?:mir\s+)?(?:etwas\s+)?(?:über|von)\s+|wann\s+(?:wurde|ist|war)\s+)/i,
      ""
    )
    .trim();
  return stripped.length >= 2 ? stripped : trimmed;
}

const WIKI_ASPECTS = [
  {
    id: "geschichte",
    terms: ["geschichte", "chronik", "historisch", "entstehung", "vergangenheit"],
    headingRe: /geschichte|chronik|histor/i
  },
  {
    id: "geografie",
    terms: ["geografie", "geographie", "lage", "nachbargemeinden", "gliederung"],
    headingRe: /geografi|geographi|lage|gliederung/i
  },
  {
    id: "politik",
    terms: ["politik", "buergermeister", "bürgermeister", "gemeinderat", "wappen"],
    headingRe: /politik|bürgermeister|gemeinderat|wappen/i
  },
  {
    id: "wirtschaft",
    terms: ["wirtschaft", "infrastruktur", "verkehr", "bahn", "unternehmen"],
    headingRe: /wirtschaft|infrastruktur|verkehr/i
  },
  {
    id: "kultur",
    terms: ["kultur", "sehenswuerdigkeiten", "sehenswürdigkeiten", "bauwerke", "brauchtum"],
    headingRe: /kultur|sehenswürdigkeiten|bauwerke|brauchtum/i
  },
  {
    id: "persoenlichkeiten",
    terms: ["persoenlichkeiten", "persönlichkeiten", "beruehmte", "berühmte", "ehrenbuerger", "ehrenbürger"],
    headingRe: /persönlichkeiten|ehrenbürger|söhne/i
  },
  {
    id: "bevoelkerung",
    terms: ["einwohner", "bevoelkerung", "bevölkerung"],
    headingRe: /bevölkerung|einwohner|demografi/i
  },
  {
    id: "klima",
    terms: ["klima", "tourismus", "sport", "freizeit"],
    headingRe: /klima|tourismus|sport|freizeit/i
  }
];

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function detectWikiAspect(rawQuery) {
  const cleaned = String(rawQuery || "").trim();
  const lower = cleaned.toLowerCase();
  if (!lower) return null;

  for (const aspect of WIKI_ASPECTS) {
    const matchedTerm = aspect.terms.find((term) => {
      const re = new RegExp(`(?:^|[^a-zäöüß])${escapeRegExp(term)}(?:$|[^a-zäöüß])`, "i");
      return re.test(lower);
    });
    if (!matchedTerm) continue;

    const stripTermRe = new RegExp(`(?:^|[^a-zäöüß])${escapeRegExp(matchedTerm)}(?=$|[^a-zäöüß])`, "ig");
    const stripPrepRe = /(?:^|[^a-zäöüß])(?:von|in|im|der|die|das|des|dem|zu|zum|zur|ueber|über|und)(?=$|[^a-zäöüß])/ig;
    const stripped = cleaned
      .replace(stripTermRe, " ")
      .replace(stripPrepRe, " ")
      .replace(stripPrepRe, " ")
      .replace(/\s+/g, " ")
      .trim();

    return {
      id: aspect.id,
      headingRe: aspect.headingRe,
      searchQuery: stripped.length >= 2 ? stripped : cleaned
    };
  }

  return null;
}

export function extractWikiSection(plainExtract, headingRe, maxLen = 620) {
  const text = String(plainExtract || "");
  if (!text || !(headingRe instanceof RegExp)) return null;

  const headingPattern = /^(={2,4})\s*([^=]+?)\s*\1\s*$/gm;
  const sections = [];
  let match;
  while ((match = headingPattern.exec(text)) !== null) {
    sections.push({
      level: match[1].length,
      title: match[2].trim(),
      headerStart: match.index,
      bodyStart: match.index + match[0].length
    });
  }

  for (let i = 0; i < sections.length; i += 1) {
    const sec = sections[i];
    if (!headingRe.test(sec.title)) continue;

    let bodyEnd = text.length;
    for (let j = i + 1; j < sections.length; j += 1) {
      if (sections[j].level <= sec.level) {
        bodyEnd = sections[j].headerStart;
        break;
      }
    }

    const rawBody = text
      .slice(sec.bodyStart, bodyEnd)
      .replace(/^(={2,4})\s*([^=]+?)\s*\1\s*$/gm, "\n$2:\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (rawBody.replace(/\s+/g, "").length < 40) continue;

    let trimmed = rawBody;
    if (trimmed.length > maxLen) {
      const slice = trimmed.slice(0, maxLen);
      const lastPeriod = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf(".\n"));
      if (lastPeriod >= Math.floor(maxLen * 0.55)) {
        trimmed = slice.slice(0, lastPeriod + 1).trim();
      } else {
        const lastSpace = slice.lastIndexOf(" ");
        trimmed = `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trim()}…`;
      }
    }

    return { sectionTitle: sec.title, text: trimmed };
  }

  return null;
}

function normalizeOpenMeteo(data) {
  const cur = data && data.current;
  const daily = data && data.daily;
  if (!cur || typeof cur.temperature_2m !== "number") return null;
  const dates = Array.isArray(daily?.time) ? daily.time : [];
  const forecast = dates.slice(0, 3).map((date, idx) => ({
    date,
    weatherCode: daily?.weather_code?.[idx] ?? cur.weather_code ?? 0,
    tempMax: daily?.temperature_2m_max?.[idx] ?? cur.temperature_2m,
    tempMin: daily?.temperature_2m_min?.[idx] ?? cur.temperature_2m,
    precipitationProbability: daily?.precipitation_probability_max?.[idx] ?? null
  }));
  const hourlyRaw = data && data.hourly;
  const hourlyTimes = Array.isArray(hourlyRaw?.time) ? hourlyRaw.time : [];
  const hourly = hourlyTimes.slice(0, 24).map((time, idx) => {
    const timeStr = String(time || "");
    const m = timeStr.match(/T(\d{2}:\d{2})/);
    return {
      time: timeStr,
      hour: m ? m[1] : timeStr.slice(-5),
      temperature: typeof hourlyRaw?.temperature_2m?.[idx] === "number" ? hourlyRaw.temperature_2m[idx] : cur.temperature_2m,
      precipitationProbability: typeof hourlyRaw?.precipitation_probability?.[idx] === "number" ? hourlyRaw.precipitation_probability[idx] : null,
      weatherCode: typeof hourlyRaw?.weather_code?.[idx] === "number" ? hourlyRaw.weather_code[idx] : cur.weather_code ?? 0
    };
  });
  return {
    current: {
      temperature: cur.temperature_2m,
      apparentTemperature: cur.apparent_temperature ?? cur.temperature_2m,
      weatherCode: cur.weather_code ?? 0,
      windSpeed: cur.wind_speed_10m ?? 0
    },
    today: {
      sunrise: daily?.sunrise?.[0] || null,
      sunset: daily?.sunset?.[0] || null
    },
    forecast,
    hourly
  };
}

async function fetchJsonWithAbort(fetchFn, url, headers = {}, timeoutMs = WEB_SEARCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json", ...headers }
    });
    if (!res || !res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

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
  const normPath = p.replace(/\/+$/, "") || "/";
  const contentType = String(headers.get("Content-Type") || "").toLowerCase();
  if (contentType.includes("text/html")) {
    headers.delete("Access-Control-Allow-Origin");
    headers.set("Content-Security-Policy", buildHttpCsp(normPath));
  }
  if (normPath === "/admin" || normPath === "/admin.html" || normPath === "/admin.js" || normPath === "/admin.css") {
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
  let weatherCache = null;
  const webCache = new Map();

  return async function handleEdgeRequest(request, env = {}) {
    const url = new URL(request.url);

    if (
      (url.pathname === "/api/web-search" || url.pathname === "/api/geo" || url.pathname === "/api/status") &&
      request.method !== "GET"
    ) {
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405, {
        Allow: "GET",
        "Cache-Control": "no-store"
      });
    }

    // Free, API-key-free first-party web search (Wikipedia DE + DuckDuckGo) & 24/7 Open-Meteo weather
    if (url.pathname === "/api/web-search" && request.method === "GET") {
      const now = nowFn();
      const type = String(url.searchParams.get("type") || "").toLowerCase();

      if (type === "weather") {
        if (weatherCache && now - weatherCache.checkedAt < WEATHER_CACHE_TTL_MS) {
          return jsonResponse(weatherCache.payload, 200, { "Cache-Control": "public, max-age=300" });
        }
        const raw = await fetchJsonWithAbort(fetchFn, OPEN_METEO_URL);
        const weather = normalizeOpenMeteo(raw);
        if (!weather) {
          return jsonResponse({ ok: false, error: "Weather upstream unavailable" }, 502);
        }
        const payload = { ok: true, source: "Open-Meteo", weather };
        weatherCache = { checkedAt: now, payload };
        return jsonResponse(payload, 200, { "Cache-Control": "public, max-age=300" });
      }

      const rawQ = String(url.searchParams.get("q") || "").trim();
      if (rawQ.length < 2 || rawQ.length > 200) {
        return jsonResponse({ ok: false, error: "Parameter q muss 2–200 Zeichen lang sein." }, 400);
      }

      const cleaned = cleanSearchQuery(rawQ);
      const cacheKey = cleaned.toLowerCase();
      const cached = webCache.get(cacheKey);
      if (cached && now - cached.checkedAt < WEB_SEARCH_CACHE_TTL_MS) {
        return jsonResponse(cached.payload, 200, { "Cache-Control": "public, max-age=600" });
      }

      let payload = null;

      // 1. German Wikipedia search + optional section extraction + REST summary fallback
      const aspect = detectWikiAspect(cleaned);
      const searchTerm = aspect?.searchQuery || cleaned;
      const wikiSearchUrl =
        `https://de.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchTerm)}&srlimit=3&utf8=1&format=json`;
      const wikiSearch = await fetchJsonWithAbort(fetchFn, wikiSearchUrl, { "User-Agent": WIKI_USER_AGENT });
      const rawHits = Array.isArray(wikiSearch?.query?.search) ? wikiSearch.query.search : [];
      const qLower = cleaned.toLowerCase();
      const hits = qLower.includes("terfens")
        ? rawHits.filter((h) => {
            const title = String(h?.title || "").toLowerCase();
            const snippet = String(h?.snippet || "").toLowerCase();
            return title.includes("terfens") || snippet.includes("terfens");
          })
        : rawHits;
      if (hits.length > 0 && hits[0]?.title) {
        const topTitle = String(hits[0].title);
        const related = hits.slice(1, 3).map((h) => String(h.title || "")).filter(Boolean);
        const fallbackWikiUrl = `https://de.wikipedia.org/wiki/${encodeURIComponent(topTitle.replace(/\s+/g, "_"))}`;

        if (aspect) {
          const fullExtractUrl =
            `https://de.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(topTitle)}&prop=extracts&explaintext=1&format=json`;
          const fullData = await fetchJsonWithAbort(fetchFn, fullExtractUrl, { "User-Agent": WIKI_USER_AGENT });
          const pages = fullData?.query?.pages && typeof fullData.query.pages === "object"
            ? Object.values(fullData.query.pages)
            : [];
          const pageExtract = typeof pages[0]?.extract === "string" ? pages[0].extract : "";
          const section = extractWikiSection(pageExtract, aspect.headingRe);
          if (section) {
            payload = {
              ok: true,
              found: true,
              source: "Wikipedia (DE)",
              title: String(pages[0]?.title || topTitle),
              sectionTitle: section.sectionTitle,
              extract: section.text,
              url: fallbackWikiUrl,
              related
            };
          }
        }

        if (!payload) {
          const summaryUrl = `https://de.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle.replace(/\s+/g, "_"))}`;
          const summary = await fetchJsonWithAbort(fetchFn, summaryUrl, { "User-Agent": WIKI_USER_AGENT });
          const extract = typeof summary?.extract === "string" ? summary.extract.trim() : "";
          if (extract) {
            payload = {
              ok: true,
              found: true,
              source: "Wikipedia (DE)",
              title: String(summary.title || topTitle),
              extract,
              url: summary?.content_urls?.desktop?.page || fallbackWikiUrl,
              related
            };
          }
        }
      }

      // 2. Fallback: DuckDuckGo Instant Answer API
      if (!payload) {
        const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleaned)}&format=json&no_html=1&skip_disambig=1&kl=at-de`;
        const ddg = await fetchJsonWithAbort(fetchFn, ddgUrl);
        const abstract = typeof ddg?.AbstractText === "string" ? ddg.AbstractText.trim() : "";
        if (abstract) {
          payload = {
            ok: true,
            found: true,
            source: "DuckDuckGo",
            title: String(ddg.Heading || cleaned),
            extract: abstract,
            url: ddg.AbstractURL || `https://duckduckgo.com/?q=${encodeURIComponent(rawQ)}`,
            related: []
          };
        } else if (Array.isArray(ddg?.RelatedTopics)) {
          const firstTopic = ddg.RelatedTopics.find((t) => t && typeof t.Text === "string" && t.Text.trim() && t.FirstURL);
          if (firstTopic) {
            payload = {
              ok: true,
              found: true,
              source: "DuckDuckGo",
              title: cleaned,
              extract: firstTopic.Text.trim(),
              url: firstTopic.FirstURL,
              related: []
            };
          }
        }
      }

      if (!payload) {
        payload = {
          ok: true,
          found: false,
          query: rawQ,
          searchUrl: `https://duckduckgo.com/?q=${encodeURIComponent(rawQ)}`
        };
      }

      if (webCache.size >= WEB_SEARCH_CACHE_MAX) {
        const oldestKey = webCache.keys().next().value;
        if (oldestKey !== undefined) webCache.delete(oldestKey);
      }
      webCache.set(cacheKey, { checkedAt: now, payload });

      return jsonResponse(payload, 200, { "Cache-Control": "public, max-age=600" });
    }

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
