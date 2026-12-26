import {
  CATEGORY_LABELS,
  buildAnnualIcsFile,
  buildIcsFile,
  formatCountdownSummary,
  formatRelativeDays,
  getCountdownParts,
  getUpcomingEvents,
  getYearProgress
} from "./events/engine.mjs";

const CUSTOM_EVENTS_KEY = "terfens_custom_events_v1";
const pad2 = (n) => String(n).padStart(2, "0");

function prefersReducedMotion() {
  try {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (_) {
    return false;
  }
}

function triggerDownload(content, filename) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadIcs(ev) {
  if (!ev) return;
  triggerDownload(buildIcsFile(ev, new Date()), `terfens-${ev.id}-${ev.targetYear}.ics`);
}

function loadCustomEvents() {
  try {
    const raw = localStorage.getItem(CUSTOM_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.id === "string" &&
        /^custom-[a-z0-9-]+$/.test(item.id) &&
        typeof item.title === "string" &&
        item.title.trim().length > 0 &&
        item.rule &&
        item.rule.type === "once" &&
        Number.isInteger(item.rule.year) &&
        Number.isInteger(item.rule.month) &&
        Number.isInteger(item.rule.day)
    );
  } catch (_) {
    return [];
  }
}

function saveCustomEvents(list) {
  try {
    localStorage.setItem(CUSTOM_EVENTS_KEY, JSON.stringify(list));
  } catch (_) {}
}

function pickDefaultFocus(upcoming) {
  if (!upcoming.length) return null;
  const sil = upcoming.find((e) => e.id === "silvester");
  if (sil && (sil.isLiveCelebration || sil.daysUntil <= 14)) {
    return sil;
  }
  return upcoming[0];
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

/* ---------------------------------------------------------
   Lightweight festive spark canvas (Silvester / Preview)
   --------------------------------------------------------- */
function createSparkController(canvas) {
  if (!canvas || !canvas.getContext) {
    return { start() {}, stop() {}, isRunning: () => false };
  }
  const ctx = canvas.getContext("2d");
  const colors = ["#e0b262", "#f6dc9b", "#5cd390", "#f4f2ec", "#93e5b7"];
  let rafId = 0;
  let running = false;
  let particles = [];
  let nextBurstAt = 0;
  let width = 0;
  let height = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function burstAt(cx, cy, count = 24) {
    const color = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.22;
      const spd = 0.7 + Math.random() * 2.1;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.4,
        life: 1,
        decay: 0.011 + Math.random() * 0.012,
        r: 1.5 + Math.random() * 1.9,
        color
      });
    }
  }

  function burst() {
    burstAt(width * (0.18 + Math.random() * 0.64), height * (0.16 + Math.random() * 0.4), 22);
  }

  let autoBursts = true;

  function frame(ts) {
    if (!running) return;
    ctx.clearRect(0, 0, width, height);
    if (autoBursts && ts >= nextBurstAt && particles.length < 140) {
      burst();
      nextBurstAt = ts + 950 + Math.random() * 900;
    }
    particles = particles.filter((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.028;
      p.vx *= 0.992;
      p.life -= p.decay;
      if (p.life <= 0) return false;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      return true;
    });
    ctx.globalAlpha = 1;
    if (!autoBursts && particles.length === 0) {
      stop();
      return;
    }
    rafId = window.requestAnimationFrame(frame);
  }

  function start(enableAuto = true) {
    if (prefersReducedMotion()) return;
    autoBursts = enableAuto;
    if (running) return;
    running = true;
    resize();
    nextBurstAt = 0;
    rafId = window.requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
  }

  function launchAt(x, y) {
    if (prefersReducedMotion()) return;
    if (!running) {
      start(false);
    } else {
      resize();
    }
    const safeX = Number.isFinite(x) ? Math.max(24, Math.min(width - 24, x)) : width * (0.25 + Math.random() * 0.5);
    const safeY = Number.isFinite(y) ? Math.max(24, Math.min(height * 0.72, y)) : height * (0.2 + Math.random() * 0.35);
    if (particles.length < 180) {
      burstAt(safeX, safeY, 26);
    }
  }

  function stop() {
    running = false;
    autoBursts = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    particles = [];
    ctx.clearRect(0, 0, width || canvas.width, height || canvas.height);
    window.removeEventListener("resize", resize);
  }

  return { start, stop, launchAt, isRunning: () => running };
}

/* ---------------------------------------------------------
   Full events.html page
   --------------------------------------------------------- */
function initEventsPage(baseCatalog) {
  const root = document.getElementById("ev-root");
  if (!root) return;

  const ui = {
    hero: document.getElementById("ev-hero-stage"),
    sparkCanvas: document.getElementById("ev-spark-canvas"),
    badge: document.getElementById("ev-focus-badge"),
    relative: document.getElementById("ev-focus-relative"),
    title: document.getElementById("ev-hero-title"),
    subtitle: document.getElementById("ev-focus-subtitle"),
    celebration: document.getElementById("ev-celebration-banner"),
    days: document.getElementById("ev-cd-days"),
    hours: document.getElementById("ev-cd-hours"),
    minutes: document.getElementById("ev-cd-minutes"),
    seconds: document.getElementById("ev-cd-seconds"),
    meta: document.getElementById("ev-focus-meta"),
    jumpSilvester: document.getElementById("ev-jump-silvester"),
    jumpPrev: document.getElementById("ev-jump-prev"),
    jumpNext: document.getElementById("ev-jump-next"),
    focusIcs: document.getElementById("ev-focus-ics"),
    focusShare: document.getElementById("ev-focus-share"),
    shareStatus: document.getElementById("ev-share-status"),
    sparkToggle: document.getElementById("ev-spark-toggle"),
    launchRocket: document.getElementById("ev-launch-rocket"),
    greetingDetails: document.getElementById("ev-greeting-details"),
    cardCanvas: document.getElementById("ev-card-canvas"),
    cardMsg: document.getElementById("ev-card-msg"),
    cardSender: document.getElementById("ev-card-sender"),
    cardTheme: document.getElementById("ev-card-theme"),
    cardDownload: document.getElementById("ev-card-download"),
    cardCopy: document.getElementById("ev-card-copy"),
    cardFeedback: document.getElementById("ev-card-feedback"),
    yearProgress: document.getElementById("ev-year-progress"),
    yearProgressLabel: document.getElementById("ev-year-progress-label"),
    downloadAllIcs: document.getElementById("ev-download-all-ics"),
    countLabel: document.getElementById("ev-count-label"),
    filterWrap: document.getElementById("ev-category-filters"),
    search: document.getElementById("ev-search"),
    grid: document.getElementById("ev-grid"),
    empty: document.getElementById("ev-empty-msg"),
    customForm: document.getElementById("ev-custom-form"),
    customTitle: document.getElementById("ev-custom-title"),
    customDate: document.getElementById("ev-custom-date"),
    customTime: document.getElementById("ev-custom-time"),
    customLocation: document.getElementById("ev-custom-location"),
    customFeedback: document.getElementById("ev-custom-feedback"),
    customList: document.getElementById("ev-custom-list")
  };

  const sparks = createSparkController(ui.sparkCanvas);
  let manualSparkPreview = false;
  let activeCategory = "all";
  let searchQuery = "";
  let currentDayKey = "";
  let customDefs = loadCustomEvents();

  function combinedCatalog() {
    return [...baseCatalog, ...customDefs];
  }

  const urlEventParam = new URLSearchParams(window.location.search).get("event");
  let upcoming = getUpcomingEvents(combinedCatalog(), new Date());
  let initialFocus = urlEventParam ? upcoming.find((e) => e.id === urlEventParam) : null;
  if (!initialFocus) initialFocus = pickDefaultFocus(upcoming);
  let focusId = initialFocus ? initialFocus.id : null;

  function getFocusedEvent() {
    return upcoming.find((e) => e.id === focusId) || pickDefaultFocus(upcoming);
  }

  function syncSparks() {
    const ev = getFocusedEvent();
    const shouldAutoRun = Boolean(ev && ev.id === "silvester" && ev.isLiveCelebration);
    if ((manualSparkPreview || shouldAutoRun) && !prefersReducedMotion()) {
      sparks.start();
    } else {
      sparks.stop();
    }
    if (ui.sparkToggle) {
      ui.sparkToggle.setAttribute("aria-pressed", String(manualSparkPreview));
      ui.sparkToggle.textContent = manualSparkPreview ? "Feuerwerk stoppen" : "Feuerwerk-Vorschau";
      ui.sparkToggle.hidden = prefersReducedMotion();
    }
    if (ui.launchRocket) {
      ui.launchRocket.hidden = prefersReducedMotion();
    }
  }

  function renderHero() {
    const now = new Date();
    const ev = getFocusedEvent();
    if (!ev) return;

    const isSilvester = ev.id === "silvester";
    ui.hero.classList.toggle("ev-hero--silvester", isSilvester);

    const catLabel = ev.isCustom ? "Eigener Countdown" : CATEGORY_LABELS[ev.category] || "Highlight";
    ui.badge.textContent = `${ev.icon ? ev.icon + " " : ""}${catLabel} · ${ev.targetYear}`;
    ui.title.textContent = isSilvester
      ? ev.isLiveCelebration
        ? `Prosit Neujahr ${ev.targetYear}!`
        : `Silvester-Countdown ${ev.targetYear}`
      : ev.title;
    ui.subtitle.textContent = ev.description;
    const timeSuffix =
      ev.isCustom && (ev.targetHour > 0 || ev.targetMinute > 0)
        ? ` um ${pad2(ev.targetHour)}:${pad2(ev.targetMinute)} Uhr`
        : "";
    ui.meta.textContent = `${ev.weekday}, ${ev.displayDate}${timeSuffix} · ${ev.location}`;

    const parts = getCountdownParts(ev.targetMs, now.getTime());
    ui.relative.textContent = formatCountdownSummary(parts, ev.isLiveCelebration);
    ui.relative.classList.toggle("ev-relative-pill--live", Boolean(ev.isLiveCelebration || ev.isToday));

    ui.celebration.hidden = !ev.isLiveCelebration;
    if (ev.isLiveCelebration) {
      ui.celebration.textContent = `Prosit Neujahr ${ev.targetYear} aus Terfens! Ein gesundes und glückliches neues Jahr im Tiroler Inntal.`;
    }

    const yp = getYearProgress(now);
    const pctStr = yp.percent.toLocaleString("de-AT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    ui.yearProgress.value = yp.permille;
    ui.yearProgress.textContent = `${pctStr} %`;
    ui.yearProgressLabel.textContent = `Jahr ${yp.year} zu ${pctStr} % geschafft`;

    if (ui.jumpSilvester) {
      ui.jumpSilvester.setAttribute("aria-pressed", String(isSilvester));
    }
    if (ui.shareStatus) {
      ui.shareStatus.textContent = "";
    }

    syncSparks();
  }

  function renderCustomList() {
    if (!ui.customList) return;
    ui.customList.textContent = "";
    if (!customDefs.length) return;

    const now = new Date();
    const frag = document.createDocumentFragment();
    for (const def of customDefs) {
      const resolved = upcoming.find((e) => e.id === def.id);
      const item = createEl("div", "ev-custom-item");

      const info = createEl("div", "ev-custom-item-info");
      info.appendChild(createEl("span", "ev-custom-item-title", `📌 ${def.title}`));
      const metaText = resolved
        ? `${resolved.weekday}, ${resolved.displayDate} · ${formatCountdownSummary(getCountdownParts(resolved.targetMs, now.getTime()))}`
        : `${pad2(def.rule.day)}.${pad2(def.rule.month)}.${def.rule.year} (vergangen)`;
      info.appendChild(createEl("span", "ev-custom-item-meta", metaText));
      item.appendChild(info);

      const btns = createEl("div", "ev-custom-item-btns");
      if (resolved) {
        const useBtn = createEl("button", "btn btn-primary ev-btn-sm", focusId === def.id ? "Aktiv" : "Anzeigen");
        useBtn.type = "button";
        useBtn.disabled = focusId === def.id;
        useBtn.addEventListener("click", () => {
          focusId = def.id;
          renderHero();
          renderList();
          renderCustomList();
          updateCountdownTick();
          ui.hero.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
        });
        btns.appendChild(useBtn);

        const icsBtn = createEl("button", "btn btn-secondary ev-btn-sm", ".ics");
        icsBtn.type = "button";
        icsBtn.addEventListener("click", () => downloadIcs(resolved));
        btns.appendChild(icsBtn);
      }

      const delBtn = createEl("button", "btn btn-secondary ev-btn-sm", "Löschen");
      delBtn.type = "button";
      delBtn.addEventListener("click", () => {
        customDefs = customDefs.filter((c) => c.id !== def.id);
        saveCustomEvents(customDefs);
        upcoming = getUpcomingEvents(combinedCatalog(), new Date());
        if (focusId === def.id) {
          const fallback = pickDefaultFocus(upcoming);
          focusId = fallback ? fallback.id : null;
        }
        renderHero();
        renderList();
        renderCustomList();
        updateCountdownTick();
      });
      btns.appendChild(delBtn);

      item.appendChild(btns);
      frag.appendChild(item);
    }
    ui.customList.appendChild(frag);
  }

  function updateCountdownTick() {
    const now = new Date();
    const refreshed = getUpcomingEvents(combinedCatalog(), now);
    const first = refreshed[0];
    const dayKey = first ? `${first.id}:${first.targetYear}:${first.targetMonth}:${first.targetDay}:${first.daysUntil}:${first.isLiveCelebration}:${refreshed.length}` : "";
    if (dayKey !== currentDayKey) {
      currentDayKey = dayKey;
      upcoming = refreshed;
      renderHero();
      renderList();
      renderCustomList();
    }

    const ev = getFocusedEvent();
    if (!ev) return;
    const parts = getCountdownParts(ev.targetMs, now.getTime());
    ui.days.textContent = String(parts.days);
    ui.hours.textContent = pad2(parts.hours);
    ui.minutes.textContent = pad2(parts.minutes);
    ui.seconds.textContent = pad2(parts.seconds);
    ui.relative.textContent = formatCountdownSummary(parts, ev.isLiveCelebration);

    if (ev.id === "silvester" && !ev.isLiveCelebration && parts.finished) {
      upcoming = getUpcomingEvents(combinedCatalog(), new Date());
      renderHero();
      renderList();
    }
  }

  function renderList() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = upcoming.filter((ev) => {
      if (activeCategory !== "all" && ev.category !== activeCategory) return false;
      if (!q) return true;
      const hay = `${ev.title} ${ev.location} ${ev.description} ${CATEGORY_LABELS[ev.category] || ""}`.toLowerCase();
      return hay.includes(q);
    });

    ui.countLabel.textContent = filtered.length === 1 ? "1 Termin" : `${filtered.length} Termine`;
    ui.empty.hidden = filtered.length > 0;
    ui.grid.textContent = "";

    const frag = document.createDocumentFragment();
    for (const ev of filtered) {
      const card = createEl("article", ev.id === focusId ? "ev-card ev-card--focused" : "ev-card");

      const top = createEl("div", "ev-card-top");
      const catCls = ev.category === "feiern" ? "ev-card-cat ev-card-cat--feiern" : "ev-card-cat";
      const label = ev.isCustom ? "Eigener Termin" : CATEGORY_LABELS[ev.category] || ev.category;
      top.appendChild(createEl("span", catCls, `${ev.icon ? ev.icon + " " : ""}${label}`));
      top.appendChild(createEl("span", "ev-card-days", formatRelativeDays(ev.daysUntil, ev.isToday, ev.isLiveCelebration)));
      card.appendChild(top);

      card.appendChild(createEl("p", "ev-card-date", `${ev.weekday}, ${ev.displayDate}`));
      card.appendChild(createEl("h3", "ev-card-title", ev.title));
      card.appendChild(createEl("p", "ev-card-loc", ev.location));
      card.appendChild(createEl("p", "ev-card-desc", ev.description));

      if (ev.link && ev.linkLabel && /^[a-z0-9/_-]+\.html(?:#[a-z0-9_-]+)?$/i.test(ev.link)) {
        const a = createEl("a", "ev-card-link", `${ev.linkLabel} →`);
        a.href = ev.link;
        card.appendChild(a);
      }

      const actions = createEl("div", "ev-card-actions");
      const focusBtn = createEl("button", "btn btn-primary ev-btn-sm", ev.id === focusId ? "Im Countdown aktiv" : "Als Countdown setzen");
      focusBtn.type = "button";
      focusBtn.disabled = ev.id === focusId;
      focusBtn.addEventListener("click", () => {
        focusId = ev.id;
        renderHero();
        renderList();
        renderCustomList();
        updateCountdownTick();
        ui.hero.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
      });
      actions.appendChild(focusBtn);

      const icsBtn = createEl("button", "btn btn-secondary ev-btn-sm", ".ics speichern");
      icsBtn.type = "button";
      icsBtn.addEventListener("click", () => downloadIcs(ev));
      actions.appendChild(icsBtn);

      card.appendChild(actions);
      frag.appendChild(card);
    }

    ui.grid.appendChild(frag);
  }

  function stepFocus(delta) {
    if (!upcoming.length) return;
    const currentIdx = upcoming.findIndex((e) => e.id === focusId);
    const nextIdx = currentIdx >= 0 ? (currentIdx + delta + upcoming.length) % upcoming.length : 0;
    focusId = upcoming[nextIdx].id;
    renderHero();
    renderList();
    renderCustomList();
    updateCountdownTick();
  }

  ui.jumpSilvester?.addEventListener("click", () => {
    focusId = "silvester";
    renderHero();
    renderList();
    renderCustomList();
    updateCountdownTick();
  });

  ui.jumpPrev?.addEventListener("click", () => stepFocus(-1));
  ui.jumpNext?.addEventListener("click", () => stepFocus(1));
  ui.focusIcs?.addEventListener("click", () => downloadIcs(getFocusedEvent()));

  ui.focusShare?.addEventListener("click", async () => {
    const ev = getFocusedEvent();
    if (!ev) return;
    const parts = getCountdownParts(ev.targetMs, Date.now());
    const summary = formatCountdownSummary(parts, ev.isLiveCelebration);
    const shareUrl = ev.isCustom
      ? "https://terfens.me/events.html"
      : `https://terfens.me/events.html?event=${encodeURIComponent(ev.id)}`;
    const text = `${ev.title} (${ev.displayDate}): ${summary}\n${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: ev.title, text });
        if (ui.shareStatus) ui.shareStatus.textContent = "Countdown geteilt!";
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        if (ui.shareStatus) ui.shareStatus.textContent = "Link & Countdown in die Zwischenablage kopiert!";
        return;
      }
      throw new Error("unavailable");
    } catch (_) {
      if (ui.shareStatus) ui.shareStatus.textContent = "Teilen abgebrochen oder nicht verfügbar.";
    }
  });

  ui.downloadAllIcs?.addEventListener("click", () => {
    const baseOnly = getUpcomingEvents(baseCatalog, new Date());
    triggerDownload(buildAnnualIcsFile(baseOnly, new Date()), "terfens-jahreskalender.ics");
  });

  ui.sparkToggle?.addEventListener("click", () => {
    manualSparkPreview = !manualSparkPreview;
    syncSparks();
  });

  ui.launchRocket?.addEventListener("click", () => {
    if (prefersReducedMotion()) return;
    const rect = ui.hero?.getBoundingClientRect();
    const w = rect ? rect.width : 640;
    const h = rect ? rect.height : 360;
    sparks.launchAt(w * (0.24 + Math.random() * 0.24), h * (0.18 + Math.random() * 0.2));
    window.setTimeout(() => {
      if (!prefersReducedMotion()) {
        sparks.launchAt(w * (0.52 + Math.random() * 0.26), h * (0.16 + Math.random() * 0.22));
      }
    }, 260);
  });

  ui.hero?.addEventListener("click", (evt) => {
    if (prefersReducedMotion()) return;
    const target = evt.target;
    if (
      target &&
      typeof target.closest === "function" &&
      target.closest("button, a, input, select, textarea, label, summary, details, .ev-year-progress-wrap")
    ) {
      return;
    }
    const ev = getFocusedEvent();
    const isSilvester = Boolean(ev && ev.id === "silvester");
    if (!manualSparkPreview && !isSilvester) return;
    const rect = ui.hero.getBoundingClientRect();
    sparks.launchAt(evt.clientX - rect.left, evt.clientY - rect.top);
  });

  function initGreetingCard() {
    const canvas = ui.cardCanvas;
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");

    const THEMES = {
      night: {
        top: "#090f1d",
        mid: "#112036",
        bot: "#1a2f40",
        glow: "rgba(224, 178, 98, 0.16)",
        accent: "#f6dc9b",
        accent2: "#5cd390",
        mountainBack: "#101b29",
        mountainFront: "#0a111a",
        text: "#f6f5f0",
        sub: "#c9d4dd"
      },
      gold: {
        top: "#1c120d",
        mid: "#3a2216",
        bot: "#251812",
        glow: "rgba(246, 200, 108, 0.24)",
        accent: "#f6d88e",
        accent2: "#e8a855",
        mountainBack: "#22150e",
        mountainFront: "#120b07",
        text: "#fff8ec",
        sub: "#ead9bf"
      },
      alpine: {
        top: "#081713",
        mid: "#103227",
        bot: "#0f241e",
        glow: "rgba(92, 211, 144, 0.20)",
        accent: "#7fe3aa",
        accent2: "#f6dc9b",
        mountainBack: "#0c211a",
        mountainFront: "#071410",
        text: "#f2faf5",
        sub: "#c1dfd0"
      }
    };

    function wrapLines(text, maxWidth, maxLines) {
      const words = String(text || "").trim().split(/\s+/).filter(Boolean);
      if (!words.length) return ["Prosit Neujahr 2027 aus Terfens!"];
      const lines = [];
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth || !line) {
          line = candidate;
        } else {
          lines.push(line);
          line = word;
          if (lines.length === maxLines - 1) break;
        }
      }
      const consumed = lines.join(" ").split(/\s+/).filter(Boolean).length;
      const rest = words.slice(consumed).join(" ");
      if (rest) {
        let finalLine = rest;
        while (ctx.measureText(finalLine).width > maxWidth && finalLine.length > 4) {
          finalLine = `${finalLine.slice(0, -2).trim()}…`;
        }
        lines.push(finalLine);
      } else if (line) {
        lines.push(line);
      }
      return lines.slice(0, maxLines);
    }

    function drawStarburst(cx, cy, radius, color, rays) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineCap = "round";
      for (let i = 0; i < rays; i += 1) {
        const a = (Math.PI * 2 * i) / rays;
        const inner = radius * (i % 2 === 0 ? 0.24 : 0.38);
        const outer = radius * (i % 2 === 0 ? 1 : 0.72);
        ctx.globalAlpha = i % 2 === 0 ? 0.85 : 0.55;
        ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.7;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer, i % 2 === 0 ? 2.6 : 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawCard() {
      const w = canvas.width;
      const h = canvas.height;
      const themeKey = ui.cardTheme?.value || "night";
      const t = THEMES[themeKey] || THEMES.night;

      // Sky gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, t.top);
      grad.addColorStop(0.58, t.mid);
      grad.addColorStop(1, t.bot);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft horizon glow
      const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.42, w * 0.52);
      glow.addColorStop(0, t.glow);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Deterministic stars
      let seed = 20270101;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 64; i += 1) {
        const sx = rand() * w;
        const sy = rand() * (h * 0.68);
        const sr = 0.8 + rand() * 1.9;
        ctx.globalAlpha = 0.25 + rand() * 0.6;
        ctx.fillStyle = i % 5 === 0 ? t.accent : "#ffffff";
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Stylized firework arcs
      drawStarburst(150, 128, 62, t.accent, 14);
      drawStarburst(805, 118, 72, t.accent2, 16);
      drawStarburst(258, 76, 36, t.accent2, 10);
      drawStarburst(702, 204, 34, t.accent, 12);

      // Back Karwendel ridge
      ctx.fillStyle = t.mountainBack;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h - 130);
      ctx.lineTo(118, h - 196);
      ctx.lineTo(222, h - 150);
      ctx.lineTo(356, h - 228);
      ctx.lineTo(492, h - 148);
      ctx.lineTo(618, h - 210);
      ctx.lineTo(758, h - 156);
      ctx.lineTo(862, h - 200);
      ctx.lineTo(w, h - 134);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Front ridge + subtle village terrace + St. Juliana church spire
      ctx.fillStyle = t.mountainFront;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h - 78);
      ctx.lineTo(148, h - 102);
      ctx.lineTo(310, h - 76);
      ctx.lineTo(445, h - 92);
      ctx.lineTo(612, h - 82);
      ctx.lineTo(768, h - 106);
      ctx.lineTo(w, h - 74);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Church spire (Pfarrkirche St. Juliana silhouette)
      const cx = 480;
      const base = h - 78;
      ctx.fillStyle = t.mountainFront;
      ctx.fillRect(cx - 26, base - 30, 52, 34);
      ctx.fillRect(cx - 10, base - 72, 20, 44);
      ctx.beginPath();
      ctx.moveTo(cx - 12, base - 72);
      ctx.lineTo(cx, base - 126);
      ctx.lineTo(cx + 12, base - 72);
      ctx.closePath();
      ctx.fill();

      // Subtle warm village windows
      ctx.fillStyle = t.accent;
      ctx.globalAlpha = 0.72;
      for (const [wx, wy] of [
        [cx - 3, base - 58],
        [cx + 11, base - 18],
        [cx - 18, base - 18],
        [cx - 72, base - 12],
        [cx + 58, base - 10],
        [cx + 96, base - 14],
        [cx - 118, base - 15]
      ]) {
        ctx.fillRect(wx, wy, 4, 6);
      }
      ctx.globalAlpha = 1;

      // Subtle editorial frame
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      // Kicker
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = t.accent;
      ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText("6123 TERFENS · TIROL", w / 2, 114);

      const getNyYear = () => {
        const sil = upcoming.find((e) => e.id === "silvester");
        if (sil && sil.targetYear) return sil.targetYear;
        return new Date().getFullYear() + 1;
      };
      const nyYear = getNyYear();
      if (ui.cardMsg && /2027/.test(ui.cardMsg.value)) {
        ui.cardMsg.value = ui.cardMsg.value.replace(/2027/g, String(nyYear));
      }

      // Fixed festive headline
      ctx.fillStyle = t.text;
      ctx.font = '700 56px Fraunces, Georgia, serif';
      ctx.fillText(`Prosit Neujahr ${nyYear}!`, w / 2, 192);

      // Custom wrapped message
      const rawMsg = (ui.cardMsg?.value || "").trim() || `Prosit Neujahr ${nyYear} aus Terfens!`;
      ctx.fillStyle = t.sub;
      ctx.font = '500 28px "Plus Jakarta Sans", system-ui, sans-serif';
      const lines = wrapLines(rawMsg, w - 180, 2);
      const startY = lines.length === 1 ? 268 : 254;
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, w / 2, startY + idx * 36);
      });

      // Optional sender
      const sender = (ui.cardSender?.value || "").trim();
      if (sender) {
        ctx.fillStyle = t.accent;
        ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`— ${sender}`, w / 2, startY + lines.length * 36 + 18);
      }

      // Footer
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText("6123 Terfens · terfens.me", w / 2, h - 38);
    }

    ui.cardMsg?.addEventListener("input", drawCard);
    ui.cardSender?.addEventListener("input", drawCard);
    ui.cardTheme?.addEventListener("change", drawCard);
    ui.greetingDetails?.addEventListener("toggle", () => {
      if (ui.greetingDetails.open) drawCard();
    });

    ui.cardDownload?.addEventListener("click", () => {
      drawCard();
      const nyYear = upcoming.find((e) => e.id === "silvester")?.targetYear || new Date().getFullYear() + 1;
      const filename = `terfens-neujahr-${nyYear}.png`;
      const finish = (href, revoke) => {
        const a = document.createElement("a");
        a.href = href;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (revoke) setTimeout(() => URL.revokeObjectURL(href), 1200);
        if (ui.cardFeedback) ui.cardFeedback.textContent = `Grußkarte gespeichert (${filename})!`;
      };
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob((blob) => {
          if (!blob) {
            if (ui.cardFeedback) ui.cardFeedback.textContent = "Bild-Export im Browser nicht verfügbar.";
            return;
          }
          finish(URL.createObjectURL(blob), true);
        }, "image/png");
      } else {
        try {
          finish(canvas.toDataURL("image/png"), false);
        } catch (_) {
          if (ui.cardFeedback) ui.cardFeedback.textContent = "Bild-Export im Browser nicht verfügbar.";
        }
      }
    });

    ui.cardCopy?.addEventListener("click", async () => {
      const nyYear = upcoming.find((e) => e.id === "silvester")?.targetYear || new Date().getFullYear() + 1;
      const msg = (ui.cardMsg?.value || "").trim() || `Prosit Neujahr ${nyYear} aus Terfens!`;
      const sender = (ui.cardSender?.value || "").trim();
      const text = `${msg}${sender ? `\n— ${sender}` : ""}\nhttps://terfens.me/events.html?event=silvester`;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(text);
          if (ui.cardFeedback) ui.cardFeedback.textContent = "Grußtext & Link in die Zwischenablage kopiert!";
          return;
        }
        throw new Error("unavailable");
      } catch (_) {
        if (ui.cardFeedback) ui.cardFeedback.textContent = "Kopieren nicht verfügbar – bitte Text manuell markieren.";
      }
    });

    drawCard();
  }

  ui.filterWrap?.addEventListener("click", (evt) => {
    const btn = evt.target.closest(".ev-filter-pill");
    if (!btn) return;
    activeCategory = btn.dataset.category || "all";
    for (const pill of ui.filterWrap.querySelectorAll(".ev-filter-pill")) {
      const isAct = pill === btn;
      pill.classList.toggle("is-active", isAct);
      pill.setAttribute("aria-pressed", String(isAct));
    }
    renderList();
  });

  ui.search?.addEventListener("input", () => {
    searchQuery = ui.search.value || "";
    renderList();
  });

  ui.customForm?.addEventListener("submit", (evt) => {
    evt.preventDefault();
    const title = (ui.customTitle?.value || "").trim();
    const dateVal = ui.customDate?.value || "";
    const timeVal = ui.customTime?.value || "00:00";
    const location = (ui.customLocation?.value || "").trim() || "Persönlicher Termin";
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      if (ui.customFeedback) ui.customFeedback.textContent = "Bitte Titel und gültiges Datum eingeben.";
      return;
    }
    const [year, month, day] = dateVal.split("-").map(Number);
    const [hour, minute] = timeVal.split(":").map((v) => Number(v) || 0);
    const newDef = {
      id: `custom-${Date.now().toString(36)}`,
      title,
      category: "feiern",
      icon: "📌",
      location,
      description: "Dein persönlicher, lokal gespeicherter Wunsch-Countdown.",
      priority: 10,
      isCustom: true,
      rule: { type: "once", year, month, day, hour, minute }
    };
    const nextUpcomingCheck = getUpcomingEvents([newDef], new Date());
    if (!nextUpcomingCheck.length) {
      if (ui.customFeedback) ui.customFeedback.textContent = "Bitte ein heutiges oder zukünftiges Datum wählen.";
      return;
    }
    customDefs.push(newDef);
    saveCustomEvents(customDefs);
    upcoming = getUpcomingEvents(combinedCatalog(), new Date());
    focusId = newDef.id;
    ui.customForm.reset();
    if (ui.customTime) ui.customTime.value = "00:00";
    if (ui.customFeedback) ui.customFeedback.textContent = `„${title}“ gespeichert & im Countdown aktiv!`;
    renderHero();
    renderList();
    renderCustomList();
    updateCountdownTick();
  });

  initGreetingCard();
  renderHero();
  renderList();
  renderCustomList();
  updateCountdownTick();
  window.setInterval(updateCountdownTick, 1000);
}

/* ---------------------------------------------------------
   Compact index.html home widget
   --------------------------------------------------------- */
function initHomeWidget(catalog) {
  const widget = document.querySelector("[data-events-home]");
  if (!widget) return;

  const titleEl = widget.querySelector("[data-ev-home-title]");
  const metaEl = widget.querySelector("[data-ev-home-meta]");
  const dEl = widget.querySelector("[data-ev-home-days]");
  const hEl = widget.querySelector("[data-ev-home-hours]");
  const mEl = widget.querySelector("[data-ev-home-minutes]");
  const sEl = widget.querySelector("[data-ev-home-seconds]");
  const listEl = widget.querySelector("[data-ev-home-list]");

  let upcoming = getUpcomingEvents(catalog, new Date());
  let lastKey = "";

  function renderHomeList(items) {
    if (!listEl) return;
    listEl.textContent = "";
    const frag = document.createDocumentFragment();
    for (const ev of items.slice(0, 3)) {
      const li = document.createElement("li");
      li.className = "home-event-row";

      const link = document.createElement("a");
      link.className = "home-event-link";
      link.href = `events.html?event=${encodeURIComponent(ev.id)}`;

      const left = createEl("div", "home-event-left");
      left.appendChild(createEl("span", "home-event-name", `${ev.icon ? ev.icon + " " : ""}${ev.title}`));
      left.appendChild(createEl("span", "home-event-date", `${ev.weekday}, ${ev.displayDate} · ${ev.location}`));

      const badge = createEl("span", "home-event-badge", formatRelativeDays(ev.daysUntil, ev.isToday, ev.isLiveCelebration));
      link.appendChild(left);
      link.appendChild(badge);
      li.appendChild(link);
      frag.appendChild(li);
    }
    listEl.appendChild(frag);
  }

  function tick() {
    const now = new Date();
    const fresh = getUpcomingEvents(catalog, now);
    const focus = pickDefaultFocus(fresh);
    if (!focus) return;

    const key = `${focus.id}:${focus.targetYear}:${focus.targetMonth}:${focus.targetDay}:${focus.daysUntil}:${focus.isLiveCelebration}`;
    if (key !== lastKey) {
      lastKey = key;
      upcoming = fresh;
      if (titleEl) {
        titleEl.textContent =
          focus.id === "silvester"
            ? focus.isLiveCelebration
              ? `Prosit Neujahr ${focus.targetYear}!`
              : `Silvester ${focus.targetYear}`
            : focus.title;
      }
      if (metaEl) {
        metaEl.textContent = `${focus.weekday}, ${focus.displayDate} · ${focus.location}`;
      }
      renderHomeList(upcoming);
    }

    const parts = getCountdownParts(focus.targetMs, now.getTime());
    if (dEl) dEl.textContent = String(parts.days);
    if (hEl) hEl.textContent = pad2(parts.hours);
    if (mEl) mEl.textContent = pad2(parts.minutes);
    if (sEl) sEl.textContent = pad2(parts.seconds);
  }

  tick();
  window.setInterval(tick, 1000);
}

async function boot() {
  const needsEvents = Boolean(document.getElementById("ev-root") || document.querySelector("[data-events-home]"));
  if (!needsEvents) return;

  try {
    const resp = await fetch("events/data/events.json");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const catalog = await resp.json();
    initEventsPage(catalog);
    initHomeWidget(catalog);
  } catch (err) {
    const status = document.getElementById("ev-status-msg");
    if (status) {
      status.hidden = false;
      status.textContent = `Event-Daten konnten nicht geladen werden (${err.message}).`;
    }
  }
}

boot();
