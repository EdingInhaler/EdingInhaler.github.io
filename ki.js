import { answerQuestion } from "./ki/engine.mjs";

const LIVE_WEATHER_ENDPOINT = "https://guessr-api.terfens.me/api/terfens-live";
const STATUS_ENDPOINT = "/api/status";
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

async function fetchWithTimeout(url, timeoutMs = 4000) {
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
  const startersEl = document.getElementById("ki-starters");
  const modePill = document.getElementById("ki-mode-pill");
  if (!messagesEl || !formEl || !inputEl) return;

  let knowledge = [];
  let eventsCatalog = [];
  let photosCatalog = [];
  let liveCache = { data: null, ts: 0 };
  let statusCache = { data: null, ts: 0 };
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

  function appendBotMessage(result, { isLoading = false } = {}) {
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

    if (!isLoading && Array.isArray(result.followUps) && result.followUps.length > 0) {
      const followRow = createEl("div", "ki-followups");
      for (const fq of result.followUps) {
        const btn = createEl("button", "ki-followup-btn", fq);
        btn.type = "button";
        btn.addEventListener("click", () => handleQuestion(fq));
        followRow.appendChild(btn);
      }
      wrap.appendChild(followRow);
    }

    messagesEl.appendChild(wrap);
    scrollBottom();
    return wrap;
  }

  async function ensureLiveData(need) {
    const now = Date.now();
    if (need === "weather") {
      if (!liveCache.data || now - liveCache.ts > LIVE_CACHE_TTL_MS) {
        const fresh = await fetchWithTimeout(LIVE_WEATHER_ENDPOINT, 4500);
        if (fresh && fresh.ok) {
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
        if (statusFresh && typeof statusFresh.online === "boolean") {
          statusCache = { data: statusFresh, ts: now };
        }
      } else if (!statusCache.data || now - statusCache.ts > LIVE_CACHE_TTL_MS) {
        const statusFresh = await fetchWithTimeout(STATUS_ENDPOINT, 3500);
        if (statusFresh && typeof statusFresh.online === "boolean") {
          statusCache = { data: statusFresh, ts: now };
        }
      }
    }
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
    }

    appendBotMessage(result);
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

  clearBtn?.addEventListener("click", () => {
    showWelcome();
    inputEl.focus();
  });

  showWelcome();

  // Support optional ?q=... deep link
  const initialQ = new URLSearchParams(window.location.search).get("q");
  if (initialQ && initialQ.trim()) {
    handleQuestion(initialQ.trim().slice(0, 280));
  }
}

boot();
