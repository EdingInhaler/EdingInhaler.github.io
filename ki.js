import { answerQuestion, formatWebSearchAnswer } from "./ki/engine.mjs";

const LIVE_WEATHER_ENDPOINT = "https://guessr-api.terfens.me/api/terfens-live";
const STATUS_ENDPOINT = "/api/status";
const WEB_SEARCH_ENDPOINT = "/api/web-search";
const LIVE_CACHE_TTL_MS = 120_000;

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function isSafeLink(url) {
  if (typeof url !== "string") return false;
  return /^https:\/\//i.test(url) || /^[a-z0-9/_-]+\.html(?:\?[a-z0-9_=&-]+)?(?:#[a-z0-9_-]+)?$/i.test(url);
}

async function fetchWithTimeout(url, timeoutMs = 4500) {
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      method: "GET",
      referrerPolicy: "no-referrer",
      signal: ctrl ? ctrl.signal : undefined
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function boot() {
  const messagesEl = document.getElementById("ki-messages");
  const formEl = document.getElementById("ki-form");
  const inputEl = document.getElementById("ki-input");
  const sendBtn = document.getElementById("ki-send-btn");
  const clearBtn = document.getElementById("ki-clear-btn");
  const webToggleBtn = document.getElementById("ki-web-toggle");
  const startersEl = document.getElementById("ki-starters");
  const modePill = document.getElementById("ki-mode-pill");
  if (!messagesEl || !formEl || !inputEl) return;

  let knowledge = [];
  let eventsCatalog = [];
  let photosCatalog = [];
  let liveCache = { data: null, ts: 0 };
  let statusCache = { data: null, ts: 0 };
  let webSearchEnabled = true;
  let busy = false;

  try {
    const [kRes, eRes, pRes] = await Promise.all([
      fetch("ki/knowledge.json"),
      fetch("events/data/events.json"),
      fetch("zeitreise/data/photos.json")
    ]);
    if (kRes.ok) knowledge = await kRes.json();
    if (eRes.ok) eventsCatalog = await eRes.json();
    if (pRes.ok) photosCatalog = await pRes.json();
  } catch (_) {
    if (modePill) modePill.textContent = "Eingeschränkt geladen";
  }

  function syncWebToggle() {
    if (webToggleBtn) {
      webToggleBtn.setAttribute("aria-pressed", String(webSearchEnabled));
      webToggleBtn.classList.toggle("is-active", webSearchEnabled);
      webToggleBtn.textContent = webSearchEnabled ? "Internet-Suche: AN" : "Internet-Suche: AUS";
    }
    if (modePill) {
      modePill.textContent = webSearchEnabled
        ? "Terfens-Wissen + Live-Daten + Web"
        : "Nur lokal / Offline-Modus";
    }
  }

  function scrollBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function clearOldFollowUps() {
    for (const node of messagesEl.querySelectorAll(".ki-followups")) {
      node.remove();
    }
  }

  function appendUserMessage(text) {
    clearOldFollowUps();
    const wrap = createEl("div", "ki-msg ki-msg--user");
    wrap.appendChild(createEl("span", "ki-msg-meta", "Du"));
    wrap.appendChild(createEl("div", "ki-bubble", text));
    messagesEl.appendChild(wrap);
    scrollBottom();
  }

  function appendBotMessage(result, { isLoading = false, originalQuery = "" } = {}) {
    const wrap = createEl("div", "ki-msg ki-msg--bot");
    wrap.appendChild(createEl("span", "ki-msg-meta", result.sourceLabel || "Terfens KI-Assistent"));
    const bubble = createEl("div", isLoading ? "ki-bubble ki-bubble--loading" : "ki-bubble", result.text);
    wrap.appendChild(bubble);

    if (!isLoading && Array.isArray(result.links) && result.links.length > 0) {
      const linksRow = createEl("div", "ki-links");
      for (const l of result.links) {
        if (!isSafeLink(l.url)) continue;
        const a = createEl("a", "ki-link-btn", `${l.label} →`);
        a.href = l.url;
        if (l.external) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        linksRow.appendChild(a);
      }
      if (linksRow.childNodes.length > 0) wrap.appendChild(linksRow);
    }

    if (!isLoading) {
      const followList = Array.isArray(result.followUps) ? result.followUps.slice() : [];
      const canDeepenWeb = webSearchEnabled && result.intent === "knowledge" && originalQuery.length >= 2;
      if (followList.length > 0 || canDeepenWeb) {
        const followRow = createEl("div", "ki-followups");
        if (canDeepenWeb) {
          const webBtn = createEl("button", "ki-followup-btn", "Im Internet vertiefen");
          webBtn.type = "button";
          webBtn.addEventListener("click", () => handleQuestion(`Suche im Internet nach ${originalQuery}`));
          followRow.appendChild(webBtn);
        }
        for (const fq of followList) {
          const btn = createEl("button", "ki-followup-btn", fq);
          btn.type = "button";
          btn.addEventListener("click", () => handleQuestion(fq));
          followRow.appendChild(btn);
        }
        wrap.appendChild(followRow);
      }
    }

    messagesEl.appendChild(wrap);
    scrollBottom();
    return wrap;
  }

  async function ensureLiveData(need) {
    const now = Date.now();
    if (need === "weather") {
      if (!liveCache.data || now - liveCache.ts > LIVE_CACHE_TTL_MS) {
        let fresh = await fetchWithTimeout(LIVE_WEATHER_ENDPOINT, 3500);
        if ((!fresh || !fresh.ok || !fresh.weather) && webSearchEnabled) {
          const fallbackWeather = await fetchWithTimeout(`${WEB_SEARCH_ENDPOINT}?type=weather`, 4500);
          if (fallbackWeather && fallbackWeather.ok && fallbackWeather.weather) {
            fresh = fallbackWeather;
          }
        }
        if (fresh && fresh.ok && fresh.weather) {
          liveCache = { data: fresh, ts: now };
        }
      }
    } else if (need === "status") {
      if (!liveCache.data || now - liveCache.ts > LIVE_CACHE_TTL_MS) {
        const [liveFresh, statusFresh] = await Promise.all([
          fetchWithTimeout(LIVE_WEATHER_ENDPOINT, 3500),
          fetchWithTimeout(STATUS_ENDPOINT, 3500)
        ]);
        if (liveFresh && liveFresh.ok) {
          liveCache = { data: liveFresh, ts: now };
        }
        if (statusFresh && (typeof statusFresh.serverOnline === "boolean" || typeof statusFresh.online === "boolean")) {
          statusCache = { data: statusFresh, ts: now };
        }
      } else if (!statusCache.data || now - statusCache.ts > LIVE_CACHE_TTL_MS) {
        const statusFresh = await fetchWithTimeout(STATUS_ENDPOINT, 3500);
        if (statusFresh && (typeof statusFresh.serverOnline === "boolean" || typeof statusFresh.online === "boolean")) {
          statusCache = { data: statusFresh, ts: now };
        }
      }
    }
  }

  async function runWebLookup(queryText) {
    const q = String(queryText || "").trim();
    if (q.length < 2) return null;
    const payload = await fetchWithTimeout(`${WEB_SEARCH_ENDPOINT}?q=${encodeURIComponent(q)}`, 5000);
    return payload;
  }

  function showWelcome() {
    messagesEl.textContent = "";
    const welcome = answerQuestion("Hallo", {
      knowledge,
      eventsCatalog,
      photosCatalog,
      now: new Date()
    });
    welcome.sourceLabel = "Terfens KI-Assistent";
    appendBotMessage(welcome);
  }

  async function handleQuestion(rawQuery) {
    const q = String(rawQuery || "").trim();
    if (!q || busy) return;
    busy = true;
    if (sendBtn) sendBtn.disabled = true;
    inputEl.value = "";

    appendUserMessage(q);

    const ctx = {
      knowledge,
      eventsCatalog,
      photosCatalog,
      now: new Date(),
      liveData: liveCache.data,
      statusData: statusCache.data
    };

    let result = answerQuestion(q, ctx);
    let shownQuery = q;

    if (result.needsLiveFetch) {
      const loadingNode = appendBotMessage(
        {
          text: result.needsLiveFetch === "weather" ? "Rufe aktuelles Wetter für Terfens ab …" : "Prüfe Live-Status der Terfens-Projekte …",
          sourceLabel: "Live-Abruf"
        },
        { isLoading: true }
      );
      await ensureLiveData(result.needsLiveFetch);
      loadingNode.remove();
      result = answerQuestion(q, {
        ...ctx,
        now: new Date(),
        liveData: liveCache.data,
        statusData: statusCache.data
      });
    } else if ((result.isFallback || result.forceWebSearch) && webSearchEnabled) {
      const lookupQuery = result.webQuery || q;
      shownQuery = lookupQuery;
      const loadingNode = appendBotMessage(
        {
          text: "Schau kostenlos im Internet nach (Wikipedia / DuckDuckGo) …",
          sourceLabel: "Internet-Suche"
        },
        { isLoading: true }
      );
      const webPayload = await runWebLookup(lookupQuery);
      loadingNode.remove();

      if (webPayload && webPayload.ok) {
        result = formatWebSearchAnswer(lookupQuery, webPayload);
      } else {
        // Offline or worker not yet redeployed: graceful clickable search links
        result = {
          text: result.forceWebSearch
            ? `Die direkte Internet-Suche ist gerade nicht erreichbar (offline oder kurz pausiert). Über die Links unten kannst du „${lookupQuery}“ direkt kostenlos nachschlagen.`
            : `${result.text}\n\nTipp: Du kannst die Frage auch direkt kostenlos bei Wikipedia oder DuckDuckGo nachschlagen.`,
          links: [
            { label: "Wikipedia durchsuchen", url: `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(lookupQuery)}`, external: true },
            { label: "DuckDuckGo durchsuchen", url: `https://duckduckgo.com/?q=${encodeURIComponent(lookupQuery)}`, external: true },
            ...(result.links || []).slice(0, 1)
          ],
          followUps: result.followUps || ["Welche Ortsteile gibt es?", "Wie ist das Wetter in Terfens?"],
          intent: "web",
          needsLiveFetch: null,
          isFallback: false,
          sourceLabel: "Web-Links (Offline-Fallback)"
        };
      }
    }

    appendBotMessage(result, { originalQuery: shownQuery });
    busy = false;
    if (sendBtn) sendBtn.disabled = false;
    inputEl.focus();
  }

  formEl.addEventListener("submit", (evt) => {
    evt.preventDefault();
    handleQuestion(inputEl.value);
  });

  startersEl?.addEventListener("click", (evt) => {
    const btn = evt.target.closest("[data-ki-prompt]");
    if (!btn) return;
    handleQuestion(btn.dataset.kiPrompt);
  });

  webToggleBtn?.addEventListener("click", () => {
    webSearchEnabled = !webSearchEnabled;
    syncWebToggle();
  });

  clearBtn?.addEventListener("click", () => {
    showWelcome();
    inputEl.focus();
  });

  syncWebToggle();
  showWelcome();

  const initialQ = new URLSearchParams(window.location.search).get("q");
  if (initialQ && initialQ.trim()) {
    handleQuestion(initialQ.trim().slice(0, 280));
  }
}

boot();
