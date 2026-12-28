import { answerQuestion, formatWebSearchAnswer } from "./ki/engine.mjs";

const LIVE_WEATHER_ENDPOINT = "https://guessr-api.terfens.me/api/terfens-live";
const STATUS_ENDPOINT = "/api/status";
const WEB_SEARCH_ENDPOINT = "/api/web-search";
const LIVE_CACHE_TTL_MS = 120_000;
const HISTORY_STORAGE_KEY = "terfens_ki_history_v1";
const MAX_HISTORY_ITEMS = 30;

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

async function copyTextSafe(text) {
  const value = String(text || "");
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (_) {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

function sanitizeHistoryEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  if (entry.role !== "user" && entry.role !== "bot") return null;
  if (typeof entry.text !== "string" || !entry.text.trim()) return null;

  if (entry.role === "user") {
    return { role: "user", text: entry.text.slice(0, 400) };
  }

  const links = Array.isArray(entry.links)
    ? entry.links
        .filter((l) => l && typeof l.label === "string" && isSafeLink(l.url))
        .slice(0, 6)
        .map((l) => ({
          label: l.label.slice(0, 80),
          url: l.url,
          external: Boolean(l.external)
        }))
    : [];

  return {
    role: "bot",
    text: entry.text.slice(0, 4000),
    sourceLabel: typeof entry.sourceLabel === "string" ? entry.sourceLabel.slice(0, 120) : "Terfens KI-Assistent",
    links,
    originalQuery: typeof entry.originalQuery === "string" ? entry.originalQuery.slice(0, 280) : ""
  };
}

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages.map(sanitizeHistoryEntry).filter(Boolean).slice(-MAX_HISTORY_ITEMS)
      : [];
    return {
      webSearchEnabled: typeof parsed.webSearchEnabled === "boolean" ? parsed.webSearchEnabled : true,
      messages
    };
  } catch (_) {
    return null;
  }
}

function savePersistedState(state) {
  try {
    const payload = {
      webSearchEnabled: Boolean(state.webSearchEnabled),
      messages: state.messages.slice(-MAX_HISTORY_ITEMS)
    };
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(payload));
  } catch (_) {
    // Ignore storage quota / private mode restrictions
  }
}

function clearPersistedState() {
  try {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch (_) {
    // Ignore
  }
}

async function boot() {
  const messagesEl = document.getElementById("ki-messages");
  const formEl = document.getElementById("ki-form");
  const inputEl = document.getElementById("ki-input");
  const sendBtn = document.getElementById("ki-send-btn");
  const exportBtn = document.getElementById("ki-export-btn");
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
  let history = [];
  let busy = false;
  let sessionEpoch = 0;

  const catalogsReady = (async () => {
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
  })();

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

  function persist() {
    savePersistedState({ webSearchEnabled, messages: history });
  }

  function scrollBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function clearOldFollowUps() {
    for (const node of messagesEl.querySelectorAll(".ki-followups")) {
      node.remove();
    }
  }

  function appendUserMessage(text, { record = true } = {}) {
    clearOldFollowUps();
    const wrap = createEl("div", "ki-msg ki-msg--user");
    wrap.appendChild(createEl("span", "ki-msg-meta", "Du"));
    wrap.appendChild(createEl("div", "ki-bubble", text));
    messagesEl.appendChild(wrap);
    if (record) {
      history.push({ role: "user", text });
      if (history.length > MAX_HISTORY_ITEMS) history = history.slice(-MAX_HISTORY_ITEMS);
      persist();
    }
    scrollBottom();
  }

  function appendBotMessage(result, { isLoading = false, originalQuery = "", record = true } = {}) {
    const wrap = createEl("div", "ki-msg ki-msg--bot");
    const headerRow = createEl("div", "ki-msg-header");
    const sourceLabel = result.sourceLabel || "Terfens KI-Assistent";
    headerRow.appendChild(createEl("span", "ki-msg-meta", sourceLabel));

    if (!isLoading) {
      const copyBtn = createEl("button", "ki-copy-btn", "Kopieren");
      copyBtn.type = "button";
      copyBtn.setAttribute("aria-label", "Antwort kopieren");
      copyBtn.addEventListener("click", async () => {
        const ok = await copyTextSafe(result.text);
        copyBtn.textContent = ok ? "Kopiert ✓" : "Fehler";
        copyBtn.classList.toggle("is-copied", ok);
        setTimeout(() => {
          copyBtn.textContent = "Kopieren";
          copyBtn.classList.remove("is-copied");
        }, 1800);
      });
      headerRow.appendChild(copyBtn);
    }

    wrap.appendChild(headerRow);
    const bubble = createEl("div", isLoading ? "ki-bubble ki-bubble--loading" : "ki-bubble", result.text);
    wrap.appendChild(bubble);

    const safeLinks = [];
    if (!isLoading && Array.isArray(result.links) && result.links.length > 0) {
      const linksRow = createEl("div", "ki-links");
      for (const l of result.links) {
        if (!isSafeLink(l.url)) continue;
        safeLinks.push({ label: l.label, url: l.url, external: Boolean(l.external) });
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

      if (record) {
        history.push({
          role: "bot",
          text: String(result.text || ""),
          sourceLabel,
          links: safeLinks,
          originalQuery
        });
        if (history.length > MAX_HISTORY_ITEMS) history = history.slice(-MAX_HISTORY_ITEMS);
        persist();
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
    return await fetchWithTimeout(`${WEB_SEARCH_ENDPOINT}?q=${encodeURIComponent(q)}`, 5000);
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
    appendBotMessage(welcome, { record: false });
  }

  function restoreHistory() {
    const saved = loadPersistedState();
    if (!saved) return false;
    webSearchEnabled = saved.webSearchEnabled;
    if (!saved.messages.length) return false;
    history = saved.messages;
    messagesEl.textContent = "";
    for (const item of history) {
      if (item.role === "user") {
        appendUserMessage(item.text, { record: false });
      } else {
        appendBotMessage(
          {
            text: item.text,
            sourceLabel: item.sourceLabel,
            links: item.links,
            followUps: []
          },
          { originalQuery: item.originalQuery || "", record: false }
        );
      }
    }
    return true;
  }

  function exportTranscript() {
    const dateStr = new Date().toISOString().slice(0, 10);
    const items = history.length
      ? history
      : [
          {
            role: "bot",
            sourceLabel: "Terfens KI-Assistent",
            text: messagesEl.querySelector(".ki-bubble")?.textContent || "Terfens KI-Chat"
          }
        ];

    const lines = [`Terfens KI-Assistent – Chat-Export (${dateStr})`, "=".repeat(48), ""];
    for (const m of items) {
      if (m.role === "user") {
        lines.push(`DU:\n${m.text}\n`);
      } else {
        lines.push(`${(m.sourceLabel || "KI").toUpperCase()}:\n${m.text}`);
        if (Array.isArray(m.links) && m.links.length > 0) {
          for (const l of m.links) {
            lines.push(`- ${l.label}: ${l.url}`);
          }
        }
        lines.push("");
      }
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `terfens-ki-chat-${dateStr}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleQuestion(rawQuery) {
    const q = String(rawQuery || "").trim();
    if (!q || busy) return;
    const myEpoch = sessionEpoch;
    busy = true;
    if (sendBtn) sendBtn.disabled = true;
    inputEl.value = "";

    appendUserMessage(q);

    await catalogsReady;
    if (myEpoch !== sessionEpoch) return;

    const readLocalDailyPass = () => {
      let today = new Date().toISOString().slice(0, 10);
      try {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Vienna",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).formatToParts(new Date());
        const map = {};
        for (const p of parts) map[p.type] = p.value;
        if (map.year && map.month && map.day) today = `${map.year}-${map.month}-${map.day}`;
      } catch (_) {}
      const readKey = (k) => {
        try {
          const raw = localStorage.getItem(k);
          return raw ? JSON.parse(raw) : null;
        } catch (_) {
          return null;
        }
      };
      const guessr = readKey("terfens-guessr-daily-v1");
      const quiz = readKey("terfens_quiz_daily_v1");
      const wort = readKey("terfens_wort_daily_v1");
      const zeit = readKey("terfens_zeitreise_daily_v1");
      const items = [
        { id: "guessr", label: "TerfensGuessr", url: "guessr.html", done: Boolean(guessr && guessr.dateKey === today) },
        { id: "quiz", label: "Terfens Quiz", url: "quiz.html", done: Boolean(quiz && quiz.dateKey === today) },
        { id: "wort", label: "Terfens-Wort", url: "wort.html", done: Boolean(wort && wort.dateKey === today && (wort.status === "won" || wort.status === "lost")) },
        { id: "zeitreise", label: "Terfens Zeitreise", url: "zeitreise.html", done: Boolean(zeit && zeit.dateKey === today) }
      ];
      return { today, items, doneCount: items.filter((i) => i.done).length, total: items.length };
    };

    const ctx = {
      knowledge,
      eventsCatalog,
      photosCatalog,
      now: new Date(),
      liveData: liveCache.data,
      statusData: statusCache.data,
      dailyPassData: readLocalDailyPass()
    };

    let result = answerQuestion(q, ctx);
    let shownQuery = q;

    if (result.needsLiveFetch) {
      const loadingNode = appendBotMessage(
        {
          text: result.needsLiveFetch === "weather" ? "Rufe aktuelles Wetter für Terfens ab …" : "Prüfe Live-Status der Terfens-Projekte …",
          sourceLabel: "Live-Abruf"
        },
        { isLoading: true, record: false }
      );
      await ensureLiveData(result.needsLiveFetch);
      loadingNode.remove();
      if (myEpoch !== sessionEpoch) return;
      result = answerQuestion(q, {
        ...ctx,
        now: new Date(),
        liveData: liveCache.data,
        statusData: statusCache.data,
        dailyPassData: readLocalDailyPass()
      });
    } else if ((result.isFallback || result.forceWebSearch) && webSearchEnabled) {
      const lookupQuery = result.webQuery || q;
      shownQuery = lookupQuery;
      const loadingNode = appendBotMessage(
        {
          text: "Schau kostenlos im Internet nach (Wikipedia / DuckDuckGo) …",
          sourceLabel: "Internet-Suche"
        },
        { isLoading: true, record: false }
      );
      const webPayload = await runWebLookup(lookupQuery);
      loadingNode.remove();
      if (myEpoch !== sessionEpoch) return;

      if (webPayload && webPayload.ok) {
        result = formatWebSearchAnswer(lookupQuery, webPayload);
      } else {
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
    } else if (result.forceWebSearch && !webSearchEnabled) {
      const lookupQuery = result.webQuery || q;
      shownQuery = lookupQuery;
      result = {
        text: `Die Internet-Suche ist aktuell deaktiviert („Nur lokal / Offline-Modus“). Aktiviere oben „Internet-Suche: AN“ oder schlage „${lookupQuery}“ direkt kostenlos bei Wikipedia oder DuckDuckGo nach.`,
        links: [
          { label: "Wikipedia durchsuchen", url: `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(lookupQuery)}`, external: true },
          { label: "DuckDuckGo durchsuchen", url: `https://duckduckgo.com/?q=${encodeURIComponent(lookupQuery)}`, external: true }
        ],
        followUps: ["Welche Ortsteile gibt es?", "Wie lange noch bis Silvester?"],
        intent: "web",
        needsLiveFetch: null,
        isFallback: false,
        sourceLabel: "Offline-Modus · Hinweis"
      };
    }

    if (myEpoch !== sessionEpoch) return;
    appendBotMessage(result, { originalQuery: shownQuery });
    busy = false;
    if (sendBtn) sendBtn.disabled = false;
    inputEl.focus();
  }

  formEl.addEventListener("submit", (evt) => {
    evt.preventDefault();
    handleQuestion(inputEl.value);
  });

  inputEl.addEventListener("keydown", (evt) => {
    if (evt.key === "ArrowUp" && inputEl.value.trim() === "") {
      for (let i = history.length - 1; i >= 0; i -= 1) {
        if (history[i].role === "user") {
          evt.preventDefault();
          inputEl.value = history[i].text;
          inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
          break;
        }
      }
    } else if (evt.key === "Escape") {
      inputEl.value = "";
    }
  });

  startersEl?.addEventListener("click", (evt) => {
    const btn = evt.target.closest("[data-ki-prompt]");
    if (!btn) return;
    handleQuestion(btn.dataset.kiPrompt);
  });

  webToggleBtn?.addEventListener("click", () => {
    webSearchEnabled = !webSearchEnabled;
    syncWebToggle();
    persist();
  });

  exportBtn?.addEventListener("click", exportTranscript);

  clearBtn?.addEventListener("click", () => {
    sessionEpoch += 1;
    busy = false;
    if (sendBtn) sendBtn.disabled = false;
    history = [];
    clearPersistedState();
    showWelcome();
    inputEl.focus();
  });

  const restored = restoreHistory();
  syncWebToggle();
  if (!restored) {
    await catalogsReady;
    if (history.length === 0) showWelcome();
  }

  const initialQ = new URLSearchParams(window.location.search).get("q");
  if (initialQ && initialQ.trim()) {
    handleQuestion(initialQ.trim().slice(0, 280));
  }
}

boot();
