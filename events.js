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

  function burst() {
    const cx = width * (0.18 + Math.random() * 0.64);
    const cy = height * (0.16 + Math.random() * 0.4);
    const color = colors[Math.floor(Math.random() * colors.length)];
    const count = 22;
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const spd = 0.7 + Math.random() * 1.9;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.35,
        life: 1,
        decay: 0.011 + Math.random() * 0.012,
        r: 1.5 + Math.random() * 1.8,
        color
      });
    }
  }

  function frame(ts) {
    if (!running) return;
    ctx.clearRect(0, 0, width, height);
    if (ts >= nextBurstAt && particles.length < 120) {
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
    rafId = window.requestAnimationFrame(frame);
  }

  function start() {
    if (running || prefersReducedMotion()) return;
    running = true;
    resize();
    nextBurstAt = 0;
    rafId = window.requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
  }

  function stop() {
    running = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    particles = [];
    ctx.clearRect(0, 0, width || canvas.width, height || canvas.height);
    window.removeEventListener("resize", resize);
  }

  return { start, stop, isRunning: () => running };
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
    const dayKey = first ? `${first.id}:${first.targetYear}:${first.targetMonth}:${first.targetDay}:${first.isLiveCelebration}:${refreshed.length}` : "";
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

    const key = `${focus.id}:${focus.targetYear}:${focus.targetMonth}:${focus.targetDay}:${focus.isLiveCelebration}`;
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
