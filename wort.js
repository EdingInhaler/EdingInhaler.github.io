import {
  MAX_ATTEMPTS,
  WORD_BANK,
  WORD_LENGTH,
  buildShareText,
  computeKeyboardStates,
  computeNextWortStats,
  defaultWortStats,
  evaluateGuess,
  getDailyWord,
  getViennaDateKey,
  normalizeGuess
} from "./wort/engine.mjs";

const DAILY_STORAGE_KEY = "terfens_wort_daily_v1";
const STATS_STORAGE_KEY = "terfens_wort_stats_v1";
const KEYBOARD_ROWS = [
  ["Q", "W", "E", "R", "T", "Z", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Y", "X", "C", "V", "B", "N", "M", "BACK"]
];

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {
    // Ignore storage quota or private mode
  }
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function boot() {
  const root = document.getElementById("wort-root");
  if (!root) return;

  const boardEl = document.getElementById("wort-board");
  const kbEl = document.getElementById("wort-keyboard");
  const toastEl = document.getElementById("wort-toast");
  const dayPillEl = document.getElementById("wort-day-pill");
  const modeDailyBtn = document.getElementById("wort-mode-daily");
  const modePracticeBtn = document.getElementById("wort-mode-practice");
  const statPlayedEl = document.getElementById("wort-stat-played");
  const statWonEl = document.getElementById("wort-stat-won");
  const statStreakEl = document.getElementById("wort-stat-streak");
  const statMaxEl = document.getElementById("wort-stat-max");
  const resultEl = document.getElementById("wort-result");
  const resultCatEl = document.getElementById("wort-result-cat");
  const resultTitleEl = document.getElementById("wort-result-title");
  const resultSolEl = document.getElementById("wort-result-solution");
  const resultFactEl = document.getElementById("wort-result-fact");
  const shareBtn = document.getElementById("wort-share-btn");
  const cardBtn = document.getElementById("wort-card-btn");
  const nextPracticeBtn = document.getElementById("wort-next-practice-btn");
  const shareStatusEl = document.getElementById("wort-share-status");
  const hintBtn = document.getElementById("wort-hint-btn");
  const hintTextEl = document.getElementById("wort-hint-text");
  const distEl = document.getElementById("wort-dist");

  const todayKey = getViennaDateKey(new Date());
  const dailyEntry = getDailyWord(todayKey);

  let stats = { ...defaultWortStats(), ...(readJson(STATS_STORAGE_KEY) || {}) };
  let mode = "daily";
  let targetEntry = dailyEntry;
  let guesses = [];
  let currentGuess = "";
  let status = "playing"; // "playing" | "won" | "lost"
  let seenPractice = new Set([dailyEntry.word]);
  let toastTimer = 0;
  let hintStage = 0; // 0 = none, 1 = category, 2 = category + first letter
  let justRevealedRow = -1;
  let shakeTimer = 0;

  function showToast(msg, autoClearMs = 2200) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    if (toastTimer) clearTimeout(toastTimer);
    if (autoClearMs > 0 && msg) {
      toastTimer = setTimeout(() => {
        toastEl.textContent = "";
      }, autoClearMs);
    }
  }

  function loadDailyState() {
    const saved = readJson(DAILY_STORAGE_KEY);
    if (saved && saved.dateKey === todayKey && Array.isArray(saved.guesses)) {
      guesses = saved.guesses.map(normalizeGuess).filter((g) => g.length === WORD_LENGTH).slice(0, MAX_ATTEMPTS);
      status = saved.status === "won" || saved.status === "lost" ? saved.status : "playing";
    } else {
      guesses = [];
      status = "playing";
    }
    currentGuess = "";
    targetEntry = dailyEntry;
  }

  function saveDailyState() {
    if (mode !== "daily") return;
    writeJson(DAILY_STORAGE_KEY, {
      dateKey: todayKey,
      dayNumber: dailyEntry.dayNumber,
      guesses,
      status,
      won: status === "won",
      attempts: guesses.length
    });
  }

  function pickPracticeWord() {
    const pool = WORD_BANK.filter((w) => !seenPractice.has(w.word));
    const source = pool.length ? pool : WORD_BANK;
    if (!pool.length) seenPractice = new Set();
    const pick = source[Math.floor(Math.random() * source.length)];
    seenPractice.add(pick.word);
    return pick;
  }

  function renderStats() {
    if (statPlayedEl) statPlayedEl.textContent = String(stats.played || 0);
    if (statWonEl) statWonEl.textContent = String(stats.won || 0);
    if (statStreakEl) statStreakEl.textContent = String(stats.currentStreak || 0);
    if (statMaxEl) statMaxEl.textContent = String(stats.maxStreak || 0);
  }

  function renderModeHeader() {
    const isDaily = mode === "daily";
    if (modeDailyBtn) {
      modeDailyBtn.classList.toggle("btn-primary", isDaily);
      modeDailyBtn.classList.toggle("btn-secondary", !isDaily);
      modeDailyBtn.setAttribute("aria-pressed", String(isDaily));
    }
    if (modePracticeBtn) {
      modePracticeBtn.classList.toggle("btn-primary", !isDaily);
      modePracticeBtn.classList.toggle("btn-secondary", isDaily);
      modePracticeBtn.setAttribute("aria-pressed", String(!isDaily));
    }
    if (dayPillEl) {
      dayPillEl.textContent = isDaily
        ? `Tages-Wort #${dailyEntry.dayNumber} · ${todayKey}`
        : `Freies Spiel · ${targetEntry.category}`;
    }
  }

  function renderHint() {
    if (!hintBtn || !hintTextEl) return;
    if (status !== "playing") {
      hintBtn.disabled = true;
      hintTextEl.textContent = "";
      return;
    }
    if (hintStage === 0) {
      hintBtn.disabled = false;
      hintBtn.textContent = "Hinweis: Kategorie";
      hintTextEl.textContent = "";
    } else if (hintStage === 1) {
      hintTextEl.textContent = `Kategorie: ${targetEntry.category}`;
      if (guesses.length >= 2) {
        hintBtn.disabled = false;
        hintBtn.textContent = "Hinweis: 1. Buchstabe";
      } else {
        hintBtn.disabled = true;
        hintBtn.textContent = "1. Buchstabe ab Versuch 3";
      }
    } else {
      hintTextEl.textContent = `Kategorie: ${targetEntry.category} · Beginnt mit „${targetEntry.word[0]}“`;
      hintBtn.disabled = true;
      hintBtn.textContent = "Alle Hinweise genutzt";
    }
  }

  function renderDistribution() {
    if (!distEl) return;
    const dist = Array.isArray(stats.dist) && stats.dist.length === MAX_ATTEMPTS
      ? stats.dist.map((n) => Math.max(0, Number(n) || 0))
      : [0, 0, 0, 0, 0, 0];
    const maxVal = Math.max(1, ...dist);
    distEl.textContent = "";
    const title = createEl("p", "wort-dist-title", "Verteilung (Tages-Wort)");
    distEl.appendChild(title);
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
      const isCurrent = mode === "daily" && status === "won" && guesses.length === i + 1;
      const row = createEl("div", isCurrent ? "wort-dist-row is-current" : "wort-dist-row");
      const lbl = createEl("span", "wort-dist-label", String(i + 1));
      const bar = createEl("progress", "wort-dist-bar");
      bar.max = maxVal;
      bar.value = dist[i];
      bar.setAttribute("aria-label", `${i + 1} Versuche: ${dist[i]} Siege`);
      const count = createEl("span", "wort-dist-count", String(dist[i]));
      row.append(lbl, bar, count);
      distEl.appendChild(row);
    }
  }

  function triggerShake() {
    if (!boardEl) return;
    const rows = boardEl.querySelectorAll(".wort-row");
    const activeRow = rows[guesses.length];
    if (!activeRow) return;
    activeRow.classList.remove("is-shake");
    void activeRow.offsetWidth;
    activeRow.classList.add("is-shake");
    if (shakeTimer) clearTimeout(shakeTimer);
    shakeTimer = setTimeout(() => activeRow.classList.remove("is-shake"), 380);
  }

  function renderBoard() {
    if (!boardEl) return;
    boardEl.textContent = "";
    const frag = document.createDocumentFragment();
    for (let r = 0; r < MAX_ATTEMPTS; r += 1) {
      const rowCls = r === justRevealedRow ? "wort-row is-just-revealed" : "wort-row";
      const rowEl = createEl("div", rowCls);
      rowEl.setAttribute("role", "row");
      const submitted = r < guesses.length;
      const word = submitted ? guesses[r] : r === guesses.length ? currentGuess : "";
      const evals = submitted ? evaluateGuess(word, targetEntry.word) : null;

      for (let c = 0; c < WORD_LENGTH; c += 1) {
        const ch = word[c] || "";
        const cls = ["wort-tile"];
        if (evals) {
          cls.push(`is-${evals[c]}`);
        } else if (ch) {
          cls.push("is-filled");
        }
        const tile = createEl("div", cls.join(" "), ch);
        tile.setAttribute("role", "gridcell");
        if (evals) {
          const stateLabel = evals[c] === "correct" ? "richtig" : evals[c] === "present" ? "andere Stelle" : "nicht enthalten";
          tile.setAttribute("aria-label", `${ch}, ${stateLabel}`);
        } else {
          tile.setAttribute("aria-label", ch || "leer");
        }
        rowEl.appendChild(tile);
      }
      frag.appendChild(rowEl);
    }
    boardEl.appendChild(frag);
    justRevealedRow = -1;
  }

  function buildKeyboard() {
    if (!kbEl) return;
    kbEl.textContent = "";
    for (const row of KEYBOARD_ROWS) {
      const rowEl = createEl("div", "wort-kb-row");
      for (const key of row) {
        const isSpecial = key === "ENTER" || key === "BACK";
        const label = key === "ENTER" ? "Enter" : key === "BACK" ? "⌫" : key;
        const btn = createEl("button", isSpecial ? "wort-key wort-key--wide" : "wort-key", label);
        btn.type = "button";
        btn.dataset.key = key;
        if (key === "BACK") btn.setAttribute("aria-label", "Buchstabe löschen");
        btn.addEventListener("click", () => handleKey(key));
        rowEl.appendChild(btn);
      }
      kbEl.appendChild(rowEl);
    }
  }

  function syncKeyboardStates() {
    if (!kbEl) return;
    const states = computeKeyboardStates(guesses, targetEntry.word);
    for (const btn of kbEl.querySelectorAll(".wort-key")) {
      const k = btn.dataset.key;
      btn.classList.remove("is-correct", "is-present", "is-absent");
      if (k && states[k]) {
        btn.classList.add(`is-${states[k]}`);
      }
    }
  }

  function renderResult() {
    if (!resultEl) return;
    if (status === "playing") {
      resultEl.hidden = true;
      return;
    }
    resultEl.hidden = false;
    if (resultCatEl) resultCatEl.textContent = targetEntry.category;
    if (resultTitleEl) {
      resultTitleEl.textContent = status === "won"
        ? `Geschafft in ${guesses.length} von ${MAX_ATTEMPTS} Versuchen!`
        : "Knapp daneben – nächstes Mal klappt’s!";
    }
    if (resultSolEl) resultSolEl.textContent = targetEntry.word;
    if (resultFactEl) resultFactEl.textContent = targetEntry.fact;
    renderDistribution();
    if (shareStatusEl) shareStatusEl.textContent = "";
    if (nextPracticeBtn) {
      nextPracticeBtn.textContent = mode === "daily" ? "Freies Spiel starten →" : "Nächstes Wort →";
    }
  }

  function renderAll() {
    renderModeHeader();
    renderStats();
    renderHint();
    renderBoard();
    syncKeyboardStates();
    renderResult();
  }

  function submitGuess() {
    if (status !== "playing") return;
    if (currentGuess.length !== WORD_LENGTH) {
      showToast(`Bitte genau ${WORD_LENGTH} Buchstaben eingeben.`);
      triggerShake();
      return;
    }
    guesses.push(currentGuess);
    justRevealedRow = guesses.length - 1;
    const attempt = currentGuess;
    currentGuess = "";

    if (attempt === targetEntry.word) {
      status = "won";
      if (mode === "daily") {
        stats = computeNextWortStats(stats, { won: true, attempts: guesses.length, dateKey: todayKey });
        writeJson(STATS_STORAGE_KEY, stats);
      }
      showToast("Stark gelöst!", 2800);
    } else if (guesses.length >= MAX_ATTEMPTS) {
      status = "lost";
      if (mode === "daily") {
        stats = computeNextWortStats(stats, { won: false, attempts: guesses.length, dateKey: todayKey });
        writeJson(STATS_STORAGE_KEY, stats);
      }
      showToast(`Gesucht war: ${targetEntry.word}`, 3500);
    }
    saveDailyState();
    renderAll();
  }

  function handleKey(rawKey) {
    if (status !== "playing") return;
    const key = String(rawKey || "").toUpperCase();
    if (key === "ENTER") {
      submitGuess();
    } else if (key === "BACK" || key === "BACKSPACE") {
      if (currentGuess.length > 0) {
        currentGuess = currentGuess.slice(0, -1);
        renderBoard();
      }
    } else if (/^[A-Z]$/.test(key) && currentGuess.length < WORD_LENGTH) {
      currentGuess += key;
      renderBoard();
    }
  }

  function startPractice() {
    mode = "practice";
    targetEntry = pickPracticeWord();
    guesses = [];
    currentGuess = "";
    status = "playing";
    hintStage = 0;
    showToast("Freies Spiel – neues Wort aus Terfens & Tirol!", 2200);
    renderAll();
  }

  hintBtn?.addEventListener("click", () => {
    if (status !== "playing") return;
    if (hintStage === 0) {
      hintStage = 1;
    } else if (hintStage === 1 && guesses.length >= 2) {
      hintStage = 2;
    }
    renderHint();
  });

  modeDailyBtn?.addEventListener("click", () => {
    mode = "daily";
    hintStage = 0;
    loadDailyState();
    showToast("", 0);
    renderAll();
  });

  modePracticeBtn?.addEventListener("click", startPractice);
  nextPracticeBtn?.addEventListener("click", startPractice);

  shareBtn?.addEventListener("click", async () => {
    const text = buildShareText({
      dayNumber: dailyEntry.dayNumber,
      dateKey: todayKey,
      guesses,
      target: targetEntry.word,
      won: status === "won",
      isPractice: mode !== "daily"
    });
    try {
      if (navigator.share) {
        await navigator.share({ title: "Terfens-Wort", text });
        if (shareStatusEl) shareStatusEl.textContent = "Ergebnis geteilt!";
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        if (shareStatusEl) shareStatusEl.textContent = "Ergebnis in die Zwischenablage kopiert!";
        return;
      }
      throw new Error("unavailable");
    } catch (_) {
      if (shareStatusEl) shareStatusEl.textContent = "Teilen abgebrochen oder nicht verfügbar.";
    }
  });

  cardBtn?.addEventListener("click", async () => {
    if (!window.TerfensShareCard) return;
    const rows = guesses.map((g) =>
      evaluateGuess(g, targetEntry.word)
        .map((st) => (st === "correct" ? "🟩" : st === "present" ? "🟨" : "⬛"))
        .join("")
    );
    const label = status === "won" ? `${guesses.length} / ${MAX_ATTEMPTS}` : `X / ${MAX_ATTEMPTS}`;
    const outcome = await window.TerfensShareCard.shareOrDownload({
      kicker: mode === "daily" ? `Terfens-Wort #${dailyEntry.dayNumber}` : "Terfens-Wort · Freies Spiel",
      title: status === "won" ? "Stark gelöst!" : "Knapp daneben!",
      score: label,
      emojis: rows.join("  "),
      subtitle: `${targetEntry.category} · ${stats.currentStreak || 0}er Serie`,
      filename: `terfens-wort-${mode}.png`,
      footer: "terfens.me/wort.html — 100 % offline spielbar"
    });
    if (outcome === "shared" && shareStatusEl) shareStatusEl.textContent = "Ergebniskarte geteilt!";
    else if (outcome === "downloaded" && shareStatusEl) shareStatusEl.textContent = "Ergebniskarte als PNG gespeichert!";
    else if (outcome === "error" && shareStatusEl) shareStatusEl.textContent = "Bild-Export nicht verfügbar.";
  });

  document.addEventListener("keydown", (evt) => {
    if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
    const tag = evt.target && evt.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const searchModal = document.getElementById("site-search-modal");
    if (searchModal && !searchModal.hidden) return;

    if (evt.key === "Enter" && status === "playing") {
      if (evt.target && evt.target.closest && evt.target.closest("a, summary, button:not(.wort-key)")) return;
      evt.preventDefault();
      handleKey("ENTER");
    } else if (evt.key === "Backspace" && status === "playing") {
      evt.preventDefault();
      handleKey("BACK");
    } else if (/^[a-zA-Z]$/.test(evt.key) && status === "playing") {
      handleKey(evt.key);
    }
  });

  buildKeyboard();
  loadDailyState();
  renderAll();
}

boot();
