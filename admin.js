function csvCell(val) {
  const raw = String(val ?? "");
  const isNegativeNumber = /^-?\d+(?:\.\d+)?$/.test(raw);
  const needsFormulaEscape = !isNegativeNumber && /^(?:[=+\-@\t\r]|[\s\u0000-\u001F]+[=+\-@])/.test(raw);
  const safe = needsFormulaEscape ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toLocalDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  const y = String(d.getFullYear());
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function aggregateDailyVisits(rows, days = 14, nowDate = new Date()) {
  const span = Math.max(1, Math.min(90, Math.floor(Number(days) || 14)));
  const ref = nowDate instanceof Date && !Number.isNaN(nowDate.getTime()) ? nowDate : new Date();
  const todayStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const buckets = [];
  const indexByKey = new Map();

  for (let offset = span - 1; offset >= 0; offset -= 1) {
    const dt = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - offset);
    const key = toLocalDateKey(dt);
    const label = `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.`;
    const bucket = { key, label, count: 0 };
    indexByKey.set(key, bucket);
    buckets.push(bucket);
  }

  if (Array.isArray(rows)) {
    rows.forEach((row) => {
      const k = toLocalDateKey(row && row.created_at);
      if (k && indexByKey.has(k)) {
        indexByKey.get(k).count += 1;
      }
    });
  }
  return buckets;
}

function aggregateTopPages(rows, limit = 6) {
  const cap = Math.max(1, Math.min(20, Math.floor(Number(limit) || 6)));
  if (!Array.isArray(rows) || !rows.length) return [];

  const counts = new Map();
  rows.forEach((row) => {
    const page = String((row && row.page) || "/").trim() || "/";
    counts.set(page, (counts.get(page) || 0) + 1);
  });

  const sorted = Array.from(counts.entries())
    .map(([page, count]) => ({ page, count }))
    .sort((a, b) => (b.count - a.count) || a.page.localeCompare(b.page))
    .slice(0, cap);

  const maxCount = sorted[0]?.count || 0;
  return sorted.map((item) => ({
    page: item.page,
    count: item.count,
    pct: maxCount ? Math.round((item.count / maxCount) * 100) : 0
  }));
}

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("admin-login-form");
  const pwInput = document.getElementById("admin-pw");
  const loadBtn = document.getElementById("load-btn");
  const clearAllBtn = document.getElementById("clear-all-btn");
  const ignoreSelfBtn = document.getElementById("ignore-self-btn");
  const statusMsg = document.getElementById("status-msg");
  const kpiWrap = document.getElementById("admin-kpis");
  const chartsWrap = document.getElementById("admin-charts");
  const chartDailyEl = document.getElementById("chart-daily");
  const chartDailyMeta = document.getElementById("chart-daily-meta");
  const chartPagesEl = document.getElementById("chart-pages");
  const chartPagesMeta = document.getElementById("chart-pages-meta");
  const filterWrap = document.getElementById("admin-filters");
  const tableContainer = document.getElementById("table-container");
  const tbody = document.getElementById("visitors-body");

  const searchInput = document.getElementById("filter-search");
  const sourceSelect = document.getElementById("filter-source");
  const pageSelect = document.getElementById("filter-page");
  const rangeSelect = document.getElementById("filter-range");
  const resetFiltersBtn = document.getElementById("reset-filters-btn");
  const exportBtn = document.getElementById("export-csv-btn");

  if (!form || !pwInput || !loadBtn || !tbody) return;

  let allRows = [];
  let filteredRows = [];
  let activePw = "";

  const getStore = (store, key) => {
    try {
      return store.getItem(key);
    } catch (_) {
      return null;
    }
  };

  const setStore = (store, key, value) => {
    try {
      store.setItem(key, value);
    } catch (_) {}
  };

  const removeStore = (store, key) => {
    try {
      store.removeItem(key);
    } catch (_) {}
  };

  function setStatus(text, isError = false) {
    statusMsg.textContent = text;
    statusMsg.classList.toggle("is-error", Boolean(isError));
  }

  function setDashboardVisible(visible) {
    kpiWrap.classList.toggle("is-hidden", !visible);
    if (chartsWrap) chartsWrap.classList.toggle("is-hidden", !visible);
    filterWrap.classList.toggle("is-hidden", !visible);
    tableContainer.classList.toggle("is-hidden", !visible);
  }

  function getAdminStorage(kind) {
    try {
      return window[kind] || null;
    } catch (_) {
      return null;
    }
  }

  function updateIgnoreBtn() {
    const ignored = getStore(getAdminStorage("localStorage"), "terfens-ignore-tracking") === "true";
    ignoreSelfBtn.setAttribute("aria-pressed", String(ignored));
    ignoreSelfBtn.textContent = ignored
      ? "Eigenes Gerät: Ignoriert (Aktivieren)"
      : "Eigenes Gerät: Wird gezählt (Ignorieren)";
  }
  updateIgnoreBtn();

  ignoreSelfBtn.addEventListener("click", () => {
    const ls = getAdminStorage("localStorage");
    const ss = getAdminStorage("sessionStorage");
    const next = getStore(ls, "terfens-ignore-tracking") !== "true";
    setStore(ls, "terfens-ignore-tracking", String(next));
    if (next) {
      removeStore(ss, "terfens-geo-cache");
      removeStore(ss, "terfens-banner-dismissed");
    }
    updateIgnoreBtn();
  });

  function topItem(items) {
    const counts = new Map();
    items.forEach((v) => {
      const k = (v || "").trim();
      if (!k || k === "Unbekannt") return;
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    let best = "–";
    let bestCount = 0;
    counts.forEach((count, key) => {
      if (count > bestCount) {
        best = key;
        bestCount = count;
      }
    });
    return bestCount ? `${best} (${bestCount})` : "–";
  }

  function populatePageFilter(rows) {
    const prev = pageSelect.value;
    const pages = Array.from(new Set(rows.map((r) => r.page || "/"))).sort();
    pageSelect.innerHTML = `<option value="all">Alle Seiten</option>`;
    pages.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p;
      opt.textContent = p;
      pageSelect.appendChild(opt);
    });
    if (pages.includes(prev)) pageSelect.value = prev;
  }

  function updateKpis(rows, filtered) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 86400000;

    let todayCount = 0;
    let sevenDayCount = 0;
    let mobileCount = 0;
    let desktopCount = 0;

    rows.forEach((r) => {
      const t = new Date(r.created_at).getTime();
      if (t >= startOfToday) todayCount += 1;
      if (t >= sevenDaysAgo) sevenDayCount += 1;
      if ((r.device || "").toLowerCase() === "mobil") mobileCount += 1;
      else desktopCount += 1;
    });

    const total = rows.length;
    const mobPct = total ? Math.round((mobileCount / total) * 100) : 0;
    const deskPct = total ? 100 - mobPct : 0;

    document.getElementById("kpi-total").textContent = String(total);
    document.getElementById("kpi-filtered").textContent = `${filtered.length} im aktuellen Filter`;
    document.getElementById("kpi-7d").textContent = String(sevenDayCount);
    document.getElementById("kpi-today").textContent = `Heute: ${todayCount}`;
    document.getElementById("kpi-devices").textContent = total ? `${mobPct}% / ${deskPct}%` : "–";
    document.getElementById("kpi-devices-sub").textContent = `${mobileCount} Mobil · ${desktopCount} Desktop`;
    document.getElementById("kpi-top-page").textContent = topItem(rows.map((r) => r.page || "/"));
    document.getElementById("kpi-top-region").textContent = `Region: ${topItem(
      rows.map((r) => [r.region, r.country].filter((v) => v && v !== "Unbekannt").join(", "))
    )}`;
  }

  function hasActiveFilters() {
    return (
      Boolean((searchInput.value || "").trim()) ||
      sourceSelect.value !== "all" ||
      pageSelect.value !== "all" ||
      rangeSelect.value !== "all"
    );
  }

  function resetFilters() {
    searchInput.value = "";
    sourceSelect.value = "all";
    pageSelect.value = "all";
    rangeSelect.value = "all";
    applyFilters();
  }

  function renderCharts(rowsAll, rowsFiltered) {
    if (chartDailyEl) {
      const daily = aggregateDailyVisits(rowsAll, 14);
      const maxDaily = Math.max(1, ...daily.map((d) => d.count));
      const sumDaily = daily.reduce((sum, d) => sum + d.count, 0);
      chartDailyEl.innerHTML = "";

      if (chartDailyMeta) {
        chartDailyMeta.textContent = sumDaily === 1 ? "1 Besuch (14 Tage)" : `${sumDaily} Besuche (14 Tage)`;
      }

      daily.forEach((d) => {
        const li = document.createElement("li");
        li.className = "bar-v-item";
        li.title = `${d.label} (${d.key}): ${d.count} ${d.count === 1 ? "Besuch" : "Besuche"}`;

        const valEl = document.createElement("span");
        valEl.className = "bar-v-val";
        valEl.textContent = d.count > 0 ? String(d.count) : "0";

        const trackEl = document.createElement("span");
        trackEl.className = "bar-v-track";

        const fillEl = document.createElement("span");
        fillEl.className = "bar-v-fill";
        fillEl.classList.toggle("is-empty", d.count === 0);
        const pct = d.count > 0 ? Math.max(8, Math.round((d.count / maxDaily) * 100)) : 0;
        fillEl.style.setProperty("--bar-pct", `${pct}%`);
        trackEl.appendChild(fillEl);

        const labelEl = document.createElement("span");
        labelEl.className = "bar-v-label";
        labelEl.textContent = d.label.slice(0, 5);

        li.appendChild(valEl);
        li.appendChild(trackEl);
        li.appendChild(labelEl);
        chartDailyEl.appendChild(li);
      });
    }

    if (chartPagesEl) {
      const topPages = aggregateTopPages(rowsFiltered, 6);
      chartPagesEl.innerHTML = "";
      if (chartPagesMeta) {
        chartPagesMeta.textContent = rowsFiltered.length === 1 ? "1 Aufruf" : `${rowsFiltered.length} Aufrufe`;
      }

      if (!topPages.length) {
        const emptyLi = document.createElement("li");
        emptyLi.className = "chart-empty";
        emptyLi.textContent = "Keine Seitenaufrufe im aktuellen Filter.";
        chartPagesEl.appendChild(emptyLi);
      } else {
        topPages.forEach((item) => {
          const li = document.createElement("li");
          li.className = "bar-h-item";

          const rowHead = document.createElement("div");
          rowHead.className = "bar-h-head";

          const nameEl = document.createElement("span");
          nameEl.className = "bar-h-name";
          nameEl.textContent = item.page;

          const countEl = document.createElement("span");
          countEl.className = "bar-h-val";
          countEl.textContent = String(item.count);

          rowHead.appendChild(nameEl);
          rowHead.appendChild(countEl);

          const trackEl = document.createElement("span");
          trackEl.className = "bar-h-track";

          const fillEl = document.createElement("span");
          fillEl.className = "bar-h-fill";
          fillEl.style.setProperty("--bar-pct", `${Math.max(4, item.pct)}%`);
          trackEl.appendChild(fillEl);

          li.appendChild(rowHead);
          li.appendChild(trackEl);
          chartPagesEl.appendChild(li);
        });
      }
    }
  }

  function applyFilters() {
    const q = (searchInput.value || "").trim().toLowerCase();
    const src = sourceSelect.value;
    const pg = pageSelect.value;
    const rng = rangeSelect.value;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    filteredRows = allRows.filter((row) => {
      if (src !== "all" && (row.location_source || "IP") !== src) return false;
      if (pg !== "all" && (row.page || "/") !== pg) return false;

      if (rng !== "all") {
        const ts = new Date(row.created_at).getTime();
        if (rng === "today" && ts < startOfToday) return false;
        if (rng === "7d" && ts < now.getTime() - 7 * 86400000) return false;
        if (rng === "30d" && ts < now.getTime() - 30 * 86400000) return false;
      }

      if (q) {
        const haystack = [
          row.city,
          row.region,
          row.country,
          row.ip_address,
          row.page,
          row.device,
          row.greeting_shown
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    exportBtn.disabled = !filteredRows.length;
    if (resetFiltersBtn) resetFiltersBtn.disabled = !hasActiveFilters();
    updateKpis(allRows, filteredRows);
    renderCharts(allRows, filteredRows);
    renderRows(filteredRows, activePw);
    setStatus(
      filteredRows.length === allRows.length
        ? `${allRows.length} Einträge geladen.`
        : `${filteredRows.length} von ${allRows.length} Einträgen angezeigt.`,
      false
    );
  }

  exportBtn.addEventListener("click", () => {
    if (!filteredRows.length) return;
    const headers = [
      "Zeitpunkt",
      "Quelle",
      "Stadt",
      "Region",
      "Land",
      "Breitengrad",
      "Laengengrad",
      "GPS_Genauigkeit_m",
      "IP_Adresse",
      "Seite",
      "Geraet",
      "Nachricht"
    ];
    const lines = [headers.map(csvCell).join(";")];
    filteredRows.forEach((r) => {
      lines.push(
        [
          r.created_at || "",
          r.location_source || "IP",
          r.city || "",
          r.region || "",
          r.country || "",
          r.latitude ?? "",
          r.longitude ?? "",
          r.gps_accuracy ?? "",
          r.ip_address || "",
          r.page || "/",
          r.device || "",
          r.greeting_shown || ""
        ]
          .map(csvCell)
          .join(";")
      );
    });
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const day = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `terfens-besucher-${day}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  async function loadVisitors(overridePw) {
    const pw = typeof overridePw === "string" && overridePw ? overridePw : pwInput.value.trim() || activePw;
    if (!pw) {
      setStatus("Bitte gib dein Admin-Passwort ein.", true);
      pwInput.focus();
      return;
    }

    setStatus("Lade Besucherdaten …", false);
    loadBtn.disabled = true;
    loadBtn.setAttribute("aria-busy", "true");
    loadBtn.textContent = "Lade …";

    try {
      const res = await fetch(`${TRACKER_CONFIG.SUPABASE_URL}/rest/v1/rpc/get_visitors`, {
        method: "POST",
        referrerPolicy: "no-referrer",
        headers: {
          "Content-Type": "application/json",
          apikey: TRACKER_CONFIG.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${TRACKER_CONFIG.SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({ admin_pw: pw })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data.message || "Zugriff verweigert.", true);
        setDashboardVisible(false);
        clearAllBtn.classList.add("is-hidden");
        return;
      }

      activePw = pw;
      allRows = Array.isArray(data) ? data : [];
      populatePageFilter(allRows);
      setDashboardVisible(true);
      clearAllBtn.classList.toggle("is-hidden", !allRows.length);
      applyFilters();
    } catch (_) {
      setStatus("Verbindungsfehler zu Supabase.", true);
    } finally {
      loadBtn.disabled = false;
      loadBtn.removeAttribute("aria-busy");
      loadBtn.textContent = "Besucher laden";
    }
  }

  function renderRows(rows, pw) {
    tbody.innerHTML = "";
    if (!rows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 8;
      td.className = "table-empty-cell";
      if (allRows.length) {
        const msgSpan = document.createElement("span");
        msgSpan.textContent = "Keine Einträge für diesen Filter gefunden. ";
        const resetInline = document.createElement("button");
        resetInline.type = "button";
        resetInline.className = "admin-btn secondary admin-btn--sm";
        resetInline.textContent = "Filter zurücksetzen";
        resetInline.addEventListener("click", () => {
          resetFilters();
          searchInput.focus();
        });
        td.appendChild(msgSpan);
        td.appendChild(resetInline);
      } else {
        td.textContent = "Noch keine Besucher aufgezeichnet.";
      }
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    rows.forEach((row) => {
      const date = new Date(row.created_at).toLocaleString("de-AT");
      const loc = [row.city, row.region, row.country].filter(Boolean).join(", ") || "Unbekannt";
      const lat = Number(row.latitude);
      const lon = Number(row.longitude);
      const isGps = row.location_source === "GPS" && Number.isFinite(lat) && Number.isFinite(lon);
      const badge = isGps
        ? `<span class="src-badge src-gps">GPS (&plusmn;${escapeHtml(row.gps_accuracy ?? "?")} m)</span>`
        : `<span class="src-badge src-ip">IP</span>`;
      const mapLink = isGps
        ? `<a class="map-link" href="https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&amp;mlon=${encodeURIComponent(lon)}#map=16/${encodeURIComponent(lat)}/${encodeURIComponent(lon)}" target="_blank" rel="noopener noreferrer">Karte &nearr;</a>`
        : "";

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td data-label="Zeitpunkt">${escapeHtml(date)}</td>
        <td data-label="Quelle">${badge}</td>
        <td data-label="Standort"><span class="table-loc-wrap">${escapeHtml(loc)}${mapLink}</span></td>
        <td data-label="IP-Adresse"><strong>${escapeHtml(row.ip_address || "–")}</strong></td>
        <td data-label="Seite">${escapeHtml(row.page || "/")}</td>
        <td data-label="Gerät">${escapeHtml(row.device || "–")}</td>
        <td data-label="Nachricht" class="msg-cell">${escapeHtml(row.greeting_shown || "–")}</td>
        <td data-label="Aktion"><button type="button" class="admin-btn secondary" data-id="${escapeHtml(row.id)}" aria-label="Eintrag vom ${escapeHtml(date)} (${escapeHtml(loc)}) löschen">Löschen</button></td>
      `;
      tr.querySelector("button").addEventListener("click", () => {
        if (window.confirm(`Diesen Besuchereintrag vom ${date} wirklich löschen?`)) {
          deleteEntry(activePw || pw, row.id);
        }
      });
      tbody.appendChild(tr);
    });
  }

  async function deleteEntry(pw, targetId) {
    const authPw = pw || pwInput.value.trim() || activePw;
    if (!authPw) {
      setStatus("Bitte gib dein Admin-Passwort ein.", true);
      return;
    }
    setStatus("Lösche Eintrag …", false);
    try {
      const res = await fetch(`${TRACKER_CONFIG.SUPABASE_URL}/rest/v1/rpc/delete_visitors`, {
        method: "POST",
        referrerPolicy: "no-referrer",
        headers: {
          "Content-Type": "application/json",
          apikey: TRACKER_CONFIG.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${TRACKER_CONFIG.SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({ admin_pw: authPw, target_id: targetId })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setStatus(errData.message || "Löschen fehlgeschlagen.", true);
        return;
      }
      await loadVisitors(authPw);
    } catch (_) {
      setStatus("Verbindungsfehler beim Löschen.", true);
    }
  }

  clearAllBtn.addEventListener("click", () => {
    if (window.confirm("Wirklich alle Einträge löschen?")) {
      deleteEntry(activePw || pwInput.value.trim(), null);
    }
  });

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener("click", resetFilters);
  }

  [searchInput, sourceSelect, pageSelect, rangeSelect].forEach((el) => {
    el.addEventListener("input", applyFilters);
    el.addEventListener("change", applyFilters);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    loadVisitors();
  });
});

/* ==================== Unified Terfens SSO Moderation Hub ==================== */
(() => {
  const MOD_API = "https://schach.terfens.me/api/mod";
  const mainTabs = document.getElementById("admin-main-tabs");
  const authMsg = document.getElementById("mod-auth-msg");
  const openLoginBtn = document.getElementById("mod-open-login-btn");
  const autoRefreshBtn = document.getElementById("mod-auto-refresh-btn");
  const refreshAllBtn = document.getElementById("mod-refresh-all-btn");
  const hubBody = document.getElementById("mod-hub-body");
  const hubKpis = document.getElementById("mod-hub-kpis");
  const activityChart = document.getElementById("hub-activity-chart");
  const hubTabs = document.getElementById("mod-hub-tabs");
  const hubStatus = document.getElementById("mod-hub-status");
  const badgeFp = document.getElementById("hub-badge-fp");
  const badgeRooms = document.getElementById("hub-badge-rooms");

  const usersBody = document.getElementById("mod-hub-users-body");
  const userSearch = document.getElementById("mod-hub-user-search");
  const userSort = document.getElementById("mod-hub-user-sort");
  const userFilterChips = document.getElementById("hub-user-filter-chips");
  const userSearchBtn = document.getElementById("mod-hub-user-search-btn");
  const userSelectAll = document.getElementById("hub-user-select-all");
  const bulkBar = document.getElementById("hub-bulk-bar");
  const bulkCount = document.getElementById("hub-bulk-count");
  const bulkKickBtn = document.getElementById("hub-bulk-kick-btn");
  const bulkBanBtn = document.getElementById("hub-bulk-ban-btn");
  const bulkDeleteBtn = document.getElementById("hub-bulk-delete-btn");
  const cleanupBtn = document.getElementById("hub-cleanup-btn");
  const ipForm = document.getElementById("mod-hub-ip-form");
  const ipInput = document.getElementById("mod-hub-ip-input");
  const ipReason = document.getElementById("mod-hub-ip-reason");
  const ipDuration = document.getElementById("mod-hub-ip-duration");
  const ipBansBody = document.getElementById("mod-hub-ipbans-body");
  const ipWlForm = document.getElementById("hub-ip-wl-form");
  const ipWlInput = document.getElementById("hub-ip-wl-input");
  const ipWlNote = document.getElementById("hub-ip-wl-note");
  const ipWlBody = document.getElementById("hub-ipwl-body");
  const fairplayBody = document.getElementById("mod-hub-fairplay-body");
  const roomsBody = document.getElementById("mod-hub-rooms-body");
  const settingsForm = document.getElementById("hub-settings-form");
  const setAnnouncement = document.getElementById("hub-setting-announcement");
  const setRegPaused = document.getElementById("hub-setting-reg-paused");
  const setMaintenance = document.getElementById("hub-setting-maintenance");
  const setChatDisabled = document.getElementById("hub-setting-chat-disabled");
  const setAnticheatLevel = document.getElementById("hub-setting-anticheat-level");
  const setMaxAcc = document.getElementById("hub-setting-max-acc");
  const clearAnnBtn = document.getElementById("hub-clear-announcement-btn");
  const seasonResetBtn = document.getElementById("hub-season-reset-btn");
  const serverStatusPill = document.getElementById("hub-server-status");
  const serverStatusText = document.getElementById("hub-server-status-text");
  const auditAction = document.getElementById("hub-audit-action");
  const auditSearch = document.getElementById("hub-audit-search");
  const auditFilterBtn = document.getElementById("hub-audit-filter-btn");
  const auditExportBtn = document.getElementById("hub-audit-export-btn");
  const auditBody = document.getElementById("mod-hub-audit-body");

  const actionModal = document.getElementById("hub-action-modal");
  const actionTitle = document.getElementById("hub-action-title");
  const actionForm = document.getElementById("hub-action-form");
  const actionClose = document.getElementById("hub-action-close");
  const actionCancel = document.getElementById("hub-action-cancel");
  const presetWrap = document.getElementById("hub-preset-wrap");
  const reasonGroup = document.getElementById("hub-reason-group");
  const reasonInput = document.getElementById("hub-action-reason");
  const durationSelect = document.getElementById("hub-action-duration");
  const banIpWrap = document.getElementById("hub-ban-ip-wrap");
  const banIpCheck = document.getElementById("hub-ban-ip-checkbox");
  const actionConfirm = document.getElementById("hub-action-confirm");

  const detailModal = document.getElementById("hub-detail-modal");
  const detailTitle = document.getElementById("hub-detail-title");
  const detailClose = document.getElementById("hub-detail-close");
  const detailBody = document.getElementById("hub-detail-body");

  if (!hubBody || !authMsg) return;

  let activeTab = "users";
  let activeFilter = "all";
  let autoTimer = null;
  let lastAuditItems = [];
  let pendingAction = null;
  const selectedIds = new Set();

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "text") node.textContent = String(v ?? "");
      else if (k === "className") node.className = v;
      else if (k === "onClick") node.addEventListener("click", v);
      else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    for (const c of children) {
      if (c === null || c === undefined) continue;
      node.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    }
    return node;
  };

  const setHubStatus = (msg, isError = false) => {
    if (!hubStatus) return;
    hubStatus.textContent = msg;
    hubStatus.classList.toggle("is-error", Boolean(isError));
  };

  const modFetch = async (path, opts = {}) => {
    const res = await fetch(`${MOD_API}${path}`, {
      credentials: "include",
      headers: {
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
        ...(opts.headers || {})
      },
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Fehler (${res.status})`);
    return data;
  };

  const fmtTime = (iso) => {
    if (!iso) return "–";
    const d = new Date(typeof iso === "number" ? iso : (String(iso).includes("T") ? iso : `${String(iso).replace(" ", "T")}Z`));
    return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString("de-AT");
  };

  const stopAutoRefresh = () => {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    if (autoRefreshBtn) {
      autoRefreshBtn.setAttribute("aria-pressed", "false");
      autoRefreshBtn.textContent = "Auto-Refresh: Aus";
    }
  };

  const updateBadges = (s, l) => {
    const fp = Number(s?.openReports || 0);
    const rm = Number(l?.activeRooms || 0);
    if (badgeFp) { badgeFp.textContent = String(fp); badgeFp.classList.toggle("is-hidden", fp <= 0); }
    if (badgeRooms) { badgeRooms.textContent = String(rm); badgeRooms.classList.toggle("is-hidden", rm <= 0); }
  };

  const closeActionModal = () => {
    actionModal?.classList.add("is-hidden");
    pendingAction = null;
  };

  const openActionModal = ({ kind, userId, username, defaultBanIp = false }) => {
    pendingAction = { kind, userId, username };
    if (reasonInput) reasonInput.value = "";
    if (durationSelect) durationSelect.value = kind === "mute" ? "24" : "";
    if (banIpCheck) banIpCheck.checked = Boolean(defaultBanIp);
    if (kind === "mute") {
      if (actionTitle) actionTitle.textContent = `Chat-Mute: ${username}`;
      presetWrap?.classList.add("is-hidden");
      reasonGroup?.classList.add("is-hidden");
      banIpWrap?.classList.add("is-hidden");
      if (actionConfirm) { actionConfirm.textContent = "Stummschalten"; actionConfirm.className = "admin-btn secondary"; }
    } else {
      if (actionTitle) actionTitle.textContent = `Konto sperren: ${username}`;
      presetWrap?.classList.remove("is-hidden");
      reasonGroup?.classList.remove("is-hidden");
      banIpWrap?.classList.remove("is-hidden");
      if (actionConfirm) { actionConfirm.textContent = "Sperren"; actionConfirm.className = "admin-btn danger"; }
    }
    actionModal?.classList.remove("is-hidden");
  };

  const checkServerHealth = async () => {
    if (!serverStatusPill || !serverStatusText) return;
    try {
      const res = await fetch("https://schach.terfens.me/api/health", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error("degraded");
      const upMin = Math.floor(Number(data.uptimeSec || 0) / 60);
      const upLabel = upMin >= 60 ? `${Math.floor(upMin / 60)}h ${upMin % 60}m` : `${upMin}m`;
      if (data.maintenanceMode) {
        serverStatusPill.className = "server-pill is-maint";
        serverStatusText.textContent = `Wartungsmodus · ${upLabel}`;
      } else {
        serverStatusPill.className = "server-pill is-online";
        serverStatusText.textContent = `Schach online · ${upLabel}`;
      }
    } catch {
      serverStatusPill.className = "server-pill is-offline";
      serverStatusText.textContent = "Schach offline / Schlafmodus";
    }
  };

  const showPgnModal = async (gameId) => {
    if (!detailModal || !detailBody || !gameId) return;
    detailTitle.textContent = `Partie PGN: ${gameId}`;
    detailBody.replaceChildren(el("p", { className: "status-msg", text: "Lädt PGN …" }));
    detailModal.classList.remove("is-hidden");
    try {
      const data = await modFetch(`/games/${encodeURIComponent(gameId)}`);
      const g = data.game;
      const pgnText = g.pgn || "*";
      detailBody.replaceChildren(
        el("div", { className: "hub-detail-section" }, [
          el("h3", { text: `${g.whiteName} vs ${g.blackName} (${g.result})` }),
          el("p", { className: "status-msg", text: `${g.timeControl} · ${g.category} · ${g.movesCount} Züge · ${fmtTime(g.createdAt)}` }),
          el("pre", { className: "hub-pgn-box", text: pgnText }),
          el("div", { className: "admin-controls" }, [
            el("button", {
              type: "button",
              className: "admin-btn",
              text: "PGN kopieren",
              onClick: async () => {
                try { await navigator.clipboard.writeText(pgnText); setHubStatus("PGN kopiert."); }
                catch { setHubStatus("Kopieren fehlgeschlagen.", true); }
              }
            })
          ])
        ])
      );
    } catch (err) {
      detailBody.replaceChildren(el("p", { className: "status-msg is-error", text: err.message }));
    }
  };

  const openUserDetail = async (userId) => {
    if (!detailModal || !detailBody || !userId) return;
    detailTitle.textContent = "Spieler-Details …";
    detailBody.replaceChildren(el("p", { className: "status-msg", text: "Lädt …" }));
    detailModal.classList.remove("is-hidden");
    try {
      const data = await modFetch(`/users/${userId}/detail`);
      const u = data.user;
      detailTitle.textContent = `Spieler: ${u.username}`;
      const sections = [];
      sections.push(
        el("div", { className: "hub-detail-section" }, [
          el("h3", { text: "Konto & IPs" }),
          el("ul", { className: "hub-detail-list" }, [
            el("li", { text: `Online: ${u.online ? "Ja (verbunden)" : "Nein"}` }),
            el("li", { text: `Elo: Bullet ${u.eloBullet} · Blitz ${u.eloBlitz} · Rapid ${u.eloRapid}` }),
            el("li", { text: `Partien: ${u.gamesPlayed} (${u.wins}S / ${u.draws}U / ${u.losses}N)` }),
            el("li", { text: `Reg-IP: ${u.registeredIp || "–"} · Letzte IP: ${u.lastIp || "–"}` }),
            el("li", { text: `Status: ${u.isAdmin ? "ADMIN (Geschützt)" : u.banned ? `Gesperrt${u.banExpiresAt ? ` bis ${fmtTime(u.banExpiresAt)}` : " (Permanent)"}` : u.fairplayRestricted ? "Eingeschränkt" : "OK"}${u.isChatMuted ? " · Chat-Mute" : ""}` })
          ])
        ])
      );

      // Admin Notes
      const notesInput = el("textarea", { className: "admin-input hub-notes-area", rows: "3", maxlength: "1000", placeholder: "Interne Notiz (nur für Admins sichtbar) …" });
      notesInput.value = u.adminNotes || "";
      sections.push(
        el("div", { className: "hub-detail-section" }, [
          el("h3", { text: "Interne Admin-Notizen" }),
          notesInput,
          el("div", { className: "admin-controls" }, [
            el("button", {
              type: "button",
              className: "admin-btn",
              text: "Notiz speichern",
              onClick: async () => {
                try {
                  await modFetch(`/users/${u.id}/notes`, { method: "POST", body: JSON.stringify({ notes: notesInput.value.trim() }) });
                  setHubStatus(`Notiz für ${u.username} gespeichert.`);
                } catch (err) { setHubStatus(err.message, true); }
              }
            })
          ])
        ])
      );

      // Rename User
      const renameIn = el("input", { type: "text", className: "admin-input", maxlength: "20", value: u.username, "aria-label": "Neuer Benutzername" });
      sections.push(
        el("div", { className: "hub-detail-section" }, [
          el("h3", { text: "Benutzer umbenennen" }),
          el("div", { className: "hub-rename-row" }, [
            renameIn,
            el("button", {
              type: "button",
              className: "admin-btn secondary",
              text: "Umbenennen",
              onClick: async () => {
                const nextName = renameIn.value.trim();
                if (!nextName || nextName === u.username) return;
                try {
                  const res = await modFetch(`/users/${u.id}/rename`, { method: "POST", body: JSON.stringify({ username: nextName }) });
                  u.username = res.user.username;
                  detailTitle.textContent = `Spieler: ${u.username}`;
                  setHubStatus(`${res.oldUsername} umbenannt zu ${res.user.username}.`);
                  await refreshCurrent();
                } catch (err) { setHubStatus(err.message, true); }
              }
            })
          ])
        ])
      );

      // Admin Warnings
      const warnings = Array.isArray(data.warnings) ? data.warnings : [];
      sections.push(
        el("div", { className: "hub-detail-section" }, [
          el("h3", { text: `Admin-Verwarnungen (${warnings.length})` }),
          warnings.length === 0
            ? el("p", { className: "status-msg", text: "Keine Verwarnungen." })
            : el("ul", { className: "hub-detail-list" }, warnings.map((w) =>
                el("li", { text: `${fmtTime(w.createdAt)} · ${w.issuedBy}: ${w.reason}` })
              )),
          !u.isAdmin ? el("div", { className: "admin-controls" }, [
            el("button", {
              type: "button",
              className: "admin-btn secondary",
              text: "Verwarnen",
              onClick: async () => {
                await warnHubUser(u.id, u.username);
                await openUserDetail(u.id);
              }
            })
          ]) : null
        ])
      );

      // Elo & Password Reset
      const buIn = el("input", { type: "text", className: "admin-input", value: String(u.eloBullet), "aria-label": "Bullet Elo" });
      const blIn = el("input", { type: "text", className: "admin-input", value: String(u.eloBlitz), "aria-label": "Blitz Elo" });
      const raIn = el("input", { type: "text", className: "admin-input", value: String(u.eloRapid), "aria-label": "Rapid Elo" });
      const tempPassSlot = el("div");
      sections.push(
        el("div", { className: "hub-detail-section" }, [
          el("h3", { text: "Elo anpassen & Passwort-Reset" }),
          el("div", { className: "hub-detail-grid" }, [
            el("div", {}, [el("label", { text: "Bullet" }), buIn]),
            el("div", {}, [el("label", { text: "Blitz" }), blIn]),
            el("div", {}, [el("label", { text: "Rapid" }), raIn]),
            el("button", {
              type: "button",
              className: "admin-btn secondary",
              text: "Elo speichern",
              onClick: async () => {
                try {
                  await modFetch(`/users/${u.id}/elo`, {
                    method: "POST",
                    body: JSON.stringify({ eloBullet: Number(buIn.value), eloBlitz: Number(blIn.value), eloRapid: Number(raIn.value) })
                  });
                  setHubStatus(`Elo für ${u.username} aktualisiert.`);
                  await refreshCurrent();
                } catch (err) { setHubStatus(err.message, true); }
              }
            })
          ]),
          !u.isAdmin ? el("div", { className: "admin-controls" }, [
            el("button", {
              type: "button",
              className: "admin-btn secondary",
              text: "Passwort zurücksetzen",
              onClick: async () => {
                if (!window.confirm(`Einmal-Passwort für "${u.username}" generieren und Sitzungen beenden?`)) return;
                try {
                  const res = await modFetch(`/users/${u.id}/reset-password`, { method: "POST" });
                  tempPassSlot.replaceChildren(
                    el("div", { className: "hub-temp-pass" }, [
                      el("span", {}, ["Neues Passwort: ", el("strong", { text: res.tempPassword })]),
                      el("button", {
                        type: "button",
                        className: "admin-btn secondary",
                        text: "Kopieren",
                        onClick: async () => {
                          try { await navigator.clipboard.writeText(res.tempPassword); setHubStatus("Einmal-Passwort kopiert."); }
                          catch { setHubStatus("Kopieren fehlgeschlagen.", true); }
                        }
                      })
                    ])
                  );
                  setHubStatus(`Passwort für ${u.username} zurückgesetzt.`);
                } catch (err) { setHubStatus(err.message, true); }
              }
            })
          ]) : null,
          tempPassSlot
        ])
      );

      const shared = Array.isArray(data.sharedIpUsers) ? data.sharedIpUsers : [];
      if (shared.length > 0) {
        sections.push(
          el("div", { className: "hub-detail-section hub-detail-alert" }, [
            el("h3", { text: `Multi-Account-Hinweis (${shared.length} weitere mit gleicher IP)` }),
            el("ul", { className: "hub-detail-list" }, shared.map((su) =>
              el("li", { text: `${su.username} (ID ${su.id})${su.banned ? " [Gesperrt]" : ""} — IP: ${su.lastIp || su.registeredIp}` })
            ))
          ])
        );
      }
      const flags = Array.isArray(data.flags) ? data.flags : [];
      if (flags.length > 0) {
        sections.push(
          el("div", { className: "hub-detail-section" }, [
            el("h3", { text: `Anti-Cheat-Flags (${flags.length})` }),
            el("ul", { className: "hub-detail-list" }, flags.map((f) =>
              el("li", { text: `${fmtTime(f.createdAt)} · ${f.gameId} · Score ${f.score} (${f.reasons.join(", ")})` })
            ))
          ])
        );
      }
      const games = Array.isArray(data.recentGames) ? data.recentGames : [];
      sections.push(
        el("div", { className: "hub-detail-section" }, [
          el("h3", { text: `Letzte Partien (${games.length})` }),
          games.length === 0
            ? el("p", { className: "status-msg", text: "Noch keine Partien." })
            : el("ul", { className: "hub-detail-list" }, games.map((g) => {
                const pgnHost = el("div");
                const pgnBtn = el("button", {
                  type: "button",
                  className: "admin-btn secondary admin-btn--sm",
                  text: "PGN",
                  onClick: () => {
                    if (pgnHost.childNodes.length > 0) { pgnHost.replaceChildren(); return; }
                    const text = g.pgn || "*";
                    pgnHost.replaceChildren(
                      el("pre", { className: "hub-pgn-box", text }),
                      el("button", {
                        type: "button",
                        className: "admin-btn secondary admin-btn--sm",
                        text: "PGN kopieren",
                        onClick: async () => {
                          try { await navigator.clipboard.writeText(text); setHubStatus("PGN kopiert."); }
                          catch { setHubStatus("Kopieren fehlgeschlagen.", true); }
                        }
                      })
                    );
                  }
                });
                return el("li", {}, [
                  el("span", { text: `${fmtTime(g.createdAt)} · ${g.whiteName} vs ${g.blackName} (${g.result})` }),
                  pgnBtn,
                  pgnHost
                ]);
              }))
        ])
      );
      detailBody.replaceChildren(...sections);
    } catch (err) {
      detailBody.replaceChildren(el("p", { className: "status-msg is-error", text: err.message }));
    }
  };

  const syncBulkBar = () => {
    if (!bulkBar || !bulkCount) return;
    const count = selectedIds.size;
    bulkBar.classList.toggle("is-hidden", count === 0);
    bulkCount.textContent = `${count} ausgewählt`;
  };

  const warnHubUser = async (userId, username) => {
    const reason = window.prompt(`Verwarnungsgrund für "${username}":`, "Bitte Fair-Play & Chat-Regeln beachten.");
    if (reason === null) return;
    const clean = reason.trim();
    if (!clean) { setHubStatus("Bitte einen Grund eingeben.", true); return; }
    try {
      const res = await modFetch(`/users/${userId}/warn`, { method: "POST", body: JSON.stringify({ reason: clean }) });
      setHubStatus(`${username}: verwarnt${res.notified ? " (live zugestellt)" : ""}.`);
    } catch (err) { setHubStatus(err.message, true); }
  };

  const renderActivityChart = (days = []) => {
    if (!activityChart) return;
    const list = Array.isArray(days) ? days : [];
    if (!list.length) {
      activityChart.replaceChildren(el("p", { className: "status-msg", text: "Keine Aktivitätsdaten." }));
      return;
    }
    const maxVal = Math.max(1, ...list.flatMap((d) => [Number(d.users || 0), Number(d.games || 0)]));
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 420 140");
    svg.setAttribute("class", "hub-activity-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "7-Tage-Aktivität: neue Accounts und gespielte Partien");
    const mkSvg = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      return n;
    };
    svg.appendChild(mkSvg("line", { x1: 12, y1: 112, x2: 408, y2: 112, stroke: "currentColor", "stroke-opacity": "0.2", "stroke-width": 1 }));
    list.forEach((d, idx) => {
      const cx = 36 + idx * 56;
      const uH = Math.round((Number(d.users || 0) / maxVal) * 84);
      const gH = Math.round((Number(d.games || 0) / maxVal) * 84);
      svg.appendChild(mkSvg("rect", { x: cx - 14, y: 112 - uH, width: 12, height: Math.max(2, uH), rx: 3, fill: "#1d5a43" }));
      svg.appendChild(mkSvg("rect", { x: cx + 2, y: 112 - gH, width: 12, height: Math.max(2, gH), rx: 3, fill: "#d99b38" }));
      const lbl = mkSvg("text", { x: cx, y: 130, "text-anchor": "middle", fill: "currentColor", "fill-opacity": "0.72", "font-size": 10 });
      lbl.textContent = d.label || "";
      svg.appendChild(lbl);
      const val = mkSvg("text", { x: cx, y: Math.max(12, 108 - Math.max(uH, gH)), "text-anchor": "middle", fill: "currentColor", "font-size": 9 });
      val.textContent = `${d.users || 0}/${d.games || 0}`;
      svg.appendChild(val);
    });
    activityChart.replaceChildren(svg);
  };

  const loadKpis = async () => {
    const data = await modFetch("/overview");
    const s = data.stats || {};
    const l = data.live || {};
    const sys = data.system || {};
    updateBadges(s, l);
    renderActivityChart(data.activity7d || []);
    const cards = [
      ["Accounts", s.totalUsers ?? 0, `${s.adminUsers ?? 0} Admin(s) · ${s.bannedUsers ?? 0} gesp.`],
      ["Online / Partien", `${l.onlineUsers ?? l.onlineSockets ?? 0} / ${l.activeRooms ?? 0}`, `IP-Bans: ${s.activeIpBans ?? 0}`],
      ["Fair-Play", `${s.openReports ?? 0} offen`, `${s.totalFlags ?? 0} Flags gesamt`],
      ["RAM / DB", `${sys.rssMb ?? 0} MB`, `SQLite: ${sys.dbSizeMb ?? 0} MB`]
    ];
    hubKpis.replaceChildren(
      ...cards.map(([label, val, sub]) =>
        el("div", { className: "admin-kpi" }, [
          el("span", { className: "admin-kpi-label", text: label }),
          el("span", { className: "admin-kpi-val", text: String(val) }),
          el("span", { className: "admin-kpi-sub", text: sub })
        ])
      )
    );
    return data;
  };

  const loadUsers = async () => {
    const params = new URLSearchParams();
    const qVal = (userSearch?.value || "").trim();
    if (qVal) params.set("q", qVal);
    if (activeFilter && activeFilter !== "all") params.set("filter", activeFilter);
    if (userSort && userSort.value && userSort.value !== "default") params.set("sort", userSort.value);
    const qs = params.toString();
    const data = await modFetch(`/users${qs ? `?${qs}` : ""}`);
    const items = data.items || [];
    const visIds = new Set(items.filter((u) => !u.isAdmin).map((u) => u.id));
    for (const id of Array.from(selectedIds)) {
      if (!visIds.has(id)) selectedIds.delete(id);
    }
    if (userSelectAll) userSelectAll.checked = visIds.size > 0 && selectedIds.size === visIds.size;
    syncBulkBar();
    if (!items.length) {
      usersBody.replaceChildren(el("tr", {}, [el("td", { colSpan: "7", text: "Keine Benutzer gefunden." })]));
      return;
    }
    usersBody.replaceChildren(
      ...items.map((u) => {
        const cb = el("input", { type: "checkbox", "aria-label": `${u.username} auswählen` });
        cb.disabled = Boolean(u.isAdmin);
        cb.checked = selectedIds.has(u.id);
        cb.dataset.hubUserId = String(u.id);
        cb.addEventListener("change", () => {
          if (cb.checked) selectedIds.add(u.id);
          else selectedIds.delete(u.id);
          syncBulkBar();
        });
        const closeMenu = (fn) => (ev) => {
          const det = ev.target.closest("details");
          if (det) det.open = false;
          fn(ev);
        };
        const primary = [
          el("button", { type: "button", className: "admin-btn secondary", text: "Details", onClick: () => openUserDetail(u.id) })
        ];
        const menuItems = [];
        if (u.isAdmin) {
          primary.push(el("span", { className: "mod-admin-pill", text: "Geschützt" }));
        } else {
          primary.push(
            u.banned
              ? el("button", {
                  type: "button",
                  className: "admin-btn",
                  text: "Entsperren",
                  onClick: async () => {
                    try {
                      await modFetch(`/users/${u.id}/ban`, { method: "POST", body: JSON.stringify({ banned: false }) });
                      setHubStatus(`${u.username}: entsperrt.`);
                      await refreshCurrent();
                    } catch (err) { setHubStatus(err.message, true); }
                  }
                })
              : el("button", {
                  type: "button",
                  className: "admin-btn danger",
                  text: "Sperren",
                  onClick: () => openActionModal({ kind: "ban", userId: u.id, username: u.username })
                })
          );
          menuItems.push(
            el("button", {
              type: "button",
              className: "admin-btn secondary",
              text: "Verwarnen",
              onClick: closeMenu(async () => { await warnHubUser(u.id, u.username); await refreshCurrent(); })
            }),
            el("button", {
              type: "button",
              className: "admin-btn secondary",
              text: u.fairplayRestricted ? "Freigeben" : "Einschränken",
              onClick: closeMenu(async () => {
                try {
                  await modFetch(`/users/${u.id}/restrict`, { method: "POST", body: JSON.stringify({ restricted: !u.fairplayRestricted }) });
                  setHubStatus(`${u.username} aktualisiert.`);
                  await refreshCurrent();
                } catch (err) { setHubStatus(err.message, true); }
              })
            }),
            u.isChatMuted
              ? el("button", {
                  type: "button",
                  className: "admin-btn secondary",
                  text: "Entmuten",
                  onClick: closeMenu(async () => {
                    try {
                      await modFetch(`/users/${u.id}/mute`, { method: "POST", body: JSON.stringify({ muted: false }) });
                      setHubStatus(`${u.username}: entmutet.`);
                      await refreshCurrent();
                    } catch (err) { setHubStatus(err.message, true); }
                  })
                })
              : el("button", {
                  type: "button",
                  className: "admin-btn secondary",
                  text: "Mute",
                  onClick: closeMenu(() => openActionModal({ kind: "mute", userId: u.id, username: u.username }))
                }),
            !u.banned && (u.lastIp || u.registeredIp)
              ? el("button", {
                  type: "button",
                  className: "admin-btn danger",
                  text: "IP bannen",
                  onClick: closeMenu(() => openActionModal({ kind: "ban", userId: u.id, username: u.username, defaultBanIp: true }))
                })
              : null,
            u.flagCount > 0 || u.fairplayWarnings > 0
              ? el("button", {
                  type: "button",
                  className: "admin-btn secondary",
                  text: "Flags löschen",
                  onClick: closeMenu(async () => {
                    if (!window.confirm(`Flags für "${u.username}" löschen?`)) return;
                    try {
                      await modFetch(`/users/${u.id}/clear-flags`, { method: "POST" });
                      setHubStatus(`${u.username}: Flags zurückgesetzt.`);
                      await refreshCurrent();
                    } catch (err) { setHubStatus(err.message, true); }
                  })
                })
              : null,
            el("button", {
              type: "button",
              className: "admin-btn secondary",
              text: "Kick",
              onClick: closeMenu(async () => {
                try {
                  await modFetch(`/users/${u.id}/kick`, { method: "POST" });
                  setHubStatus(`${u.username}: gekickt.`);
                } catch (err) { setHubStatus(err.message, true); }
              })
            }),
            el("button", {
              type: "button",
              className: "admin-btn danger",
              text: "Löschen",
              onClick: closeMenu(async () => {
                if (!window.confirm(`Benutzer "${u.username}" unwiderruflich löschen?`)) return;
                try {
                  await modFetch(`/users/${u.id}`, { method: "DELETE" });
                  setHubStatus(`${u.username}: gelöscht.`);
                  await refreshCurrent();
                } catch (err) { setHubStatus(err.message, true); }
              })
            })
          );
          primary.push(
            el("details", { className: "hub-action-menu" }, [
              el("summary", { className: "admin-btn secondary", "aria-label": `Weitere Aktionen für ${u.username}`, text: "⋯" }),
              el("div", { className: "hub-action-menu-list" }, menuItems)
            ])
          );
        }
        return el("tr", {}, [
          el("td", { "data-label": "Auswahl" }, [cb]),
          el("td", { "data-label": "Benutzer" }, [
            u.online ? el("span", { className: "hub-online-dot", title: "Gerade online" }) : null,
            el("button", { type: "button", className: "hub-link-btn", text: u.username, onClick: () => openUserDetail(u.id) }),
            u.isAdmin ? el("span", { className: "mod-admin-pill", text: "ADMIN" }) : null
          ]),
          el("td", { "data-label": "Elo", text: `${u.eloBullet} / ${u.eloBlitz} / ${u.eloRapid}` }),
          el("td", { "data-label": "IP", text: u.lastIp || u.registeredIp || "–" }),
          el("td", { "data-label": "Fair-Play", text: `${u.fairplayWarnings} Warn. · ${u.flagCount} Flags${u.adminWarningCount > 0 ? ` · ${u.adminWarningCount} Admin-Verw.` : ""}` }),
          el("td", { "data-label": "Status", text: `${u.banned ? (u.banExpiresAt ? `Gesperrt bis ${fmtTime(u.banExpiresAt)}` : "Gesperrt") : u.fairplayRestricted ? "Eingeschränkt" : "OK"}${u.isChatMuted ? " · Muted" : ""}` }),
          el("td", { "data-label": "Aktionen" }, [el("div", { className: "mod-hub-actions" }, primary)])
        ]);
      })
    );
  };

  const loadIpBans = async () => {
    const data = await modFetch("/ip-bans");
    const items = data.items || [];
    if (!items.length) {
      ipBansBody.replaceChildren(el("tr", {}, [el("td", { colSpan: "5", text: "Keine aktiven IP-Bans." })]));
    } else {
      ipBansBody.replaceChildren(
        ...items.map((b) =>
          el("tr", {}, [
            el("td", { "data-label": "IP" }, [el("strong", { text: b.ip })]),
            el("td", { "data-label": "Grund", text: b.reason || "–" }),
            el("td", { "data-label": "Ablauf", text: b.expiresAt ? fmtTime(b.expiresAt) : "Permanent" }),
            el("td", { "data-label": "Erstellt", text: fmtTime(b.createdAt) }),
            el("td", { "data-label": "Aktion" }, [
              el("button", {
                type: "button",
                className: "admin-btn secondary",
                text: "Entbannen",
                onClick: async () => {
                  try {
                    await modFetch(`/ip-bans/${b.id}`, { method: "DELETE" });
                    setHubStatus(`IP ${b.ip} entbannt.`);
                    await refreshCurrent();
                  } catch (err) { setHubStatus(err.message, true); }
                }
              })
            ])
          ])
        )
      );
    }

    if (ipWlBody) {
      const wl = Array.isArray(data.whitelist) ? data.whitelist : [];
      if (!wl.length) {
        ipWlBody.replaceChildren(el("tr", {}, [el("td", { colSpan: "4", text: "Keine IP-Ausnahmen eingetragen." })]));
      } else {
        ipWlBody.replaceChildren(
          ...wl.map((entry) =>
            el("tr", {}, [
              el("td", { "data-label": "IP" }, [el("strong", { text: entry.ip })]),
              el("td", { "data-label": "Notiz", text: entry.note || "–" }),
              el("td", { "data-label": "Erstellt", text: fmtTime(entry.createdAt) }),
              el("td", { "data-label": "Aktion" }, [
                el("button", {
                  type: "button",
                  className: "admin-btn danger",
                  text: "Entfernen",
                  onClick: async () => {
                    try {
                      await modFetch(`/ip-whitelist/${entry.id}`, { method: "DELETE" });
                      setHubStatus(`IP ${entry.ip} von Whitelist entfernt.`);
                      await loadIpBans();
                    } catch (err) { setHubStatus(err.message, true); }
                  }
                })
              ])
            ])
          )
        );
      }
    }
  };

  const loadFairPlay = async () => {
    const data = await modFetch("/fairplay");
    const rows = [];
    for (const r of data.reports || []) {
      rows.push(
        el("tr", {}, [
          el("td", { "data-label": "Typ", text: "Meldung" }),
          el("td", { "data-label": "Partie", text: r.gameId }),
          el("td", { "data-label": "Details", text: `${r.reporterName} → ${r.reportedName || "–"}: ${r.reason}${r.details ? ` (${r.details})` : ""}` }),
          el("td", { "data-label": "Status", text: r.status }),
          el("td", { "data-label": "Aktion" }, [
            el("div", { className: "mod-hub-actions" }, [
              el("button", { type: "button", className: "admin-btn secondary", text: "PGN", onClick: () => showPgnModal(r.gameId) }),
              r.status !== "reviewed"
                ? el("button", { type: "button", className: "admin-btn secondary", text: "Geprüft", onClick: async () => { await modFetch(`/reports/${r.id}/status`, { method: "POST", body: JSON.stringify({ status: "reviewed" }) }); await refreshCurrent(); } })
                : null,
              r.status !== "dismissed"
                ? el("button", { type: "button", className: "admin-btn secondary", text: "Verwerfen", onClick: async () => { await modFetch(`/reports/${r.id}/status`, { method: "POST", body: JSON.stringify({ status: "dismissed" }) }); await refreshCurrent(); } })
                : null,
              r.reportedUserId && !r.reportedBanned
                ? el("button", { type: "button", className: "admin-btn danger", text: "Sperren", onClick: () => openActionModal({ kind: "ban", userId: r.reportedUserId, username: r.reportedName || `ID ${r.reportedUserId}` }) })
                : null
            ])
          ])
        ])
      );
    }
    for (const f of data.flags || []) {
      rows.push(
        el("tr", {}, [
          el("td", { "data-label": "Typ", text: "Anti-Cheat Flag" }),
          el("td", { "data-label": "Partie", text: f.gameId }),
          el("td", { "data-label": "Details" }, [
            el("button", { type: "button", className: "hub-link-btn", text: f.username, onClick: () => openUserDetail(f.userId) }),
            document.createTextNode(`: ${(f.reasons || []).join(", ")}`)
          ]),
          el("td", { "data-label": "Score", text: `Score ${f.score}` }),
          el("td", { "data-label": "Aktion" }, [
            el("div", { className: "mod-hub-actions" }, [
              el("button", { type: "button", className: "admin-btn secondary", text: "PGN", onClick: () => showPgnModal(f.gameId) }),
              !f.userBanned
                ? el("button", { type: "button", className: "admin-btn danger", text: "Sperren", onClick: () => openActionModal({ kind: "ban", userId: f.userId, username: f.username }) })
                : null,
              el("button", {
                type: "button",
                className: "admin-btn secondary",
                text: "Flags löschen",
                onClick: async () => {
                  await modFetch(`/users/${f.userId}/clear-flags`, { method: "POST" });
                  setHubStatus(`${f.username}: Flags gelöscht.`);
                  await refreshCurrent();
                }
              })
            ])
          ])
        ])
      );
    }
    if (!rows.length) {
      rows.push(el("tr", {}, [el("td", { colSpan: "5", text: "Keine Meldungen oder Flags." })]));
    }
    fairplayBody.replaceChildren(...rows);
  };

  const loadRooms = async (overviewData) => {
    const data = overviewData || (await modFetch("/overview"));
    const rooms = data.rooms || [];
    if (!rooms.length) {
      roomsBody.replaceChildren(el("tr", {}, [el("td", { colSpan: "5", text: "Keine aktiven Räume." })]));
      return;
    }
    roomsBody.replaceChildren(
      ...rooms.map((r) =>
        el("tr", {}, [
          el("td", { "data-label": "Raum", text: r.id }),
          el("td", { "data-label": "Status", text: r.status }),
          el("td", { "data-label": "Spieler", text: `${r.white?.name || "–"} vs ${r.black?.name || "–"}` }),
          el("td", { "data-label": "Modus", text: `${r.timeControl} · ${r.movesCount} Züge` }),
          el("td", { "data-label": "Aktion" }, [
            r.status !== "finished"
              ? el("div", { className: "mod-hub-actions" }, [
                  el("a", {
                    href: `https://schach.terfens.me/?watch=${encodeURIComponent(r.id)}`,
                    target: "_blank",
                    rel: "noopener",
                    className: "admin-btn",
                    text: "Zuschauen"
                  }),
                  el("button", {
                    type: "button",
                    className: "admin-btn secondary",
                    text: "Nachricht",
                    onClick: async () => {
                      const text = window.prompt(`Admin-Nachricht an Raum ${r.id}:`);
                      if (!text || !text.trim()) return;
                      try {
                        await modFetch(`/rooms/${encodeURIComponent(r.id)}/message`, { method: "POST", body: JSON.stringify({ text: text.trim() }) });
                        setHubStatus(`Nachricht in Raum ${r.id} gesendet.`);
                      } catch (err) { setHubStatus(err.message, true); }
                    }
                  }),
                  el("button", {
                    type: "button",
                    className: "admin-btn secondary",
                    text: "Chat leeren",
                    onClick: async () => {
                      try {
                        await modFetch(`/rooms/${encodeURIComponent(r.id)}/clear-chat`, { method: "POST" });
                        setHubStatus(`Chat in Raum ${r.id} geleert.`);
                      } catch (err) { setHubStatus(err.message, true); }
                    }
                  }),
                  el("button", {
                    type: "button",
                    className: "admin-btn danger",
                    text: "Abbrechen",
                    onClick: async () => {
                      try {
                        await modFetch(`/rooms/${encodeURIComponent(r.id)}/abort`, { method: "POST" });
                        setHubStatus(`Raum ${r.id} abgebrochen.`);
                        await refreshCurrent();
                      } catch (err) { setHubStatus(err.message, true); }
                    }
                  })
                ])
              : el("span", { text: "Beendet" })
          ])
        ])
      )
    );
  };

  const loadSettings = async () => {
    const s = await modFetch("/settings");
    if (setAnnouncement) setAnnouncement.value = s.announcement || "";
    if (setRegPaused) setRegPaused.checked = Boolean(s.registrationsPaused);
    if (setMaintenance) setMaintenance.checked = Boolean(s.maintenanceMode);
    if (setChatDisabled) setChatDisabled.checked = Boolean(s.globalChatDisabled);
    if (setAnticheatLevel) setAnticheatLevel.value = s.antiCheatLevel || "normal";
    if (setMaxAcc) setMaxAcc.value = String(s.maxAccountsPerIp ?? 1);
  };

  const loadAudit = async () => {
    const params = new URLSearchParams();
    if (auditAction?.value) params.set("action", auditAction.value);
    if (auditSearch?.value.trim()) params.set("q", auditSearch.value.trim());
    const qs = params.toString();
    const data = await modFetch(`/audit${qs ? `?${qs}` : ""}`);
    const items = data.items || [];
    lastAuditItems = items;
    if (!items.length) {
      auditBody.replaceChildren(el("tr", {}, [el("td", { colSpan: "5", text: "Keine passenden Audit-Einträge." })]));
      return;
    }
    auditBody.replaceChildren(
      ...items.map((a) =>
        el("tr", {}, [
          el("td", { text: fmtTime(a.createdAt) }),
          el("td", { text: a.action }),
          el("td", { text: a.target || "–" }),
          el("td", { text: a.details || "–" }),
          el("td", { text: a.adminIp || "–" })
        ])
      )
    );
  };

  const refreshCurrent = async () => {
    setHubStatus("");
    try {
      const ov = await loadKpis();
      if (activeTab === "users") await loadUsers();
      else if (activeTab === "ipbans") await loadIpBans();
      else if (activeTab === "fairplay") await loadFairPlay();
      else if (activeTab === "rooms") await loadRooms(ov);
      else if (activeTab === "settings") await loadSettings();
      else if (activeTab === "audit") await loadAudit();
    } catch (err) {
      setHubStatus(err.message, true);
    }
  };

  const syncAuthState = (user) => {
    if (user && user.isAdmin) {
      authMsg.textContent = `Angemeldet als Admin: ${user.username}`;
      authMsg.classList.remove("is-error");
      openLoginBtn?.classList.add("is-hidden");
      autoRefreshBtn?.classList.remove("is-hidden");
      refreshAllBtn?.classList.remove("is-hidden");
      hubBody.classList.remove("is-hidden");
      refreshCurrent();
    } else if (user) {
      stopAutoRefresh();
      authMsg.textContent = `Angemeldet als "${user.username}" — dieses Konto hat keine Admin-Rechte.`;
      authMsg.classList.add("is-error");
      openLoginBtn?.classList.remove("is-hidden");
      autoRefreshBtn?.classList.add("is-hidden");
      refreshAllBtn?.classList.add("is-hidden");
      hubBody.classList.add("is-hidden");
    } else {
      stopAutoRefresh();
      authMsg.textContent = "Bitte melde dich mit deinem Terfens-Admin-Konto an.";
      authMsg.classList.remove("is-error");
      openLoginBtn?.classList.remove("is-hidden");
      autoRefreshBtn?.classList.add("is-hidden");
      refreshAllBtn?.classList.add("is-hidden");
      hubBody.classList.add("is-hidden");
    }
  };

  mainTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-main-tab]");
    if (!btn) return;
    const target = btn.dataset.mainTab;
    mainTabs.querySelectorAll("[data-main-tab]").forEach((b) => {
      const cur = b === btn;
      b.classList.toggle("is-active", cur);
      b.classList.toggle("secondary", !cur);
      b.setAttribute("aria-selected", String(cur));
    });
    document.querySelectorAll("[data-main-panel]").forEach((p) => {
      p.classList.toggle("is-hidden", p.dataset.mainPanel !== target);
    });
  });

  openLoginBtn?.addEventListener("click", () => {
    if (window.TerfensAuth && typeof window.TerfensAuth.openModal === "function") {
      window.TerfensAuth.openModal();
    }
  });
  refreshAllBtn?.addEventListener("click", refreshCurrent);
  autoRefreshBtn?.addEventListener("click", () => {
    if (autoTimer) {
      stopAutoRefresh();
    } else {
      autoTimer = setInterval(refreshCurrent, 10000);
      autoRefreshBtn.setAttribute("aria-pressed", "true");
      autoRefreshBtn.textContent = "Auto-Refresh: 10s";
      refreshCurrent();
    }
  });
  userSearchBtn?.addEventListener("click", refreshCurrent);
  userSearch?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); refreshCurrent(); } });

  hubTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-hub-tab]");
    if (!btn) return;
    activeTab = btn.dataset.hubTab;
    hubTabs.querySelectorAll("[data-hub-tab]").forEach((b) => {
      const cur = b === btn;
      b.classList.toggle("is-active", cur);
      b.classList.toggle("secondary", !cur);
      b.setAttribute("aria-selected", String(cur));
    });
    hubBody.querySelectorAll("[data-hub-panel]").forEach((p) => {
      p.classList.toggle("is-hidden", p.dataset.hubPanel !== activeTab);
    });
    refreshCurrent();
  });

  presetWrap?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-hub-preset]");
    if (chip && reasonInput) reasonInput.value = chip.dataset.hubPreset || "";
  });
  actionClose?.addEventListener("click", closeActionModal);
  actionCancel?.addEventListener("click", closeActionModal);
  actionModal?.addEventListener("click", (e) => { if (e.target === actionModal) closeActionModal(); });
  actionForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pendingAction) return;
    const { kind, userId, username } = pendingAction;
    const durationHours = durationSelect?.value ? Number(durationSelect.value) : null;
    try {
      if (kind === "mute") {
        await modFetch(`/users/${userId}/mute`, { method: "POST", body: JSON.stringify({ muted: true, durationHours }) });
        setHubStatus(`${username}: im Chat stummgeschaltet.`);
      } else {
        const res = await modFetch(`/users/${userId}/ban`, {
          method: "POST",
          body: JSON.stringify({
            banned: true,
            banIp: Boolean(banIpCheck?.checked),
            reason: (reasonInput?.value || "").trim(),
            durationHours
          })
        });
        setHubStatus(`${username}: gesperrt${res.bannedIp ? ` (+ IP ${res.bannedIp.ip})` : ""}.`);
      }
      closeActionModal();
      await refreshCurrent();
    } catch (err) {
      setHubStatus(err.message, true);
    }
  });

  detailClose?.addEventListener("click", () => detailModal?.classList.add("is-hidden"));
  detailModal?.addEventListener("click", (e) => { if (e.target === detailModal) detailModal.classList.add("is-hidden"); });

  ipForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ip = ipInput.value.trim();
    if (!ip) return;
    try {
      await modFetch("/ip-bans", {
        method: "POST",
        body: JSON.stringify({
          ip,
          reason: ipReason.value.trim(),
          durationHours: ipDuration.value ? Number(ipDuration.value) : null
        })
      });
      ipInput.value = "";
      ipReason.value = "";
      ipDuration.value = "";
      setHubStatus(`IP ${ip} gesperrt.`);
      await refreshCurrent();
    } catch (err) {
      setHubStatus(err.message, true);
    }
  });

  if (userFilterChips) {
    userFilterChips.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-hub-filter]");
      if (!chip) return;
      activeFilter = chip.dataset.hubFilter || "all";
      userFilterChips.querySelectorAll(".hub-chip").forEach((b) => {
        b.classList.toggle("is-active", b === chip);
      });
      loadUsers().catch((err) => setHubStatus(err.message, true));
    });
  }
  userSort?.addEventListener("change", () => loadUsers().catch((err) => setHubStatus(err.message, true)));

  ipWlForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ip = ipWlInput.value.trim();
    if (!ip) return;
    try {
      await modFetch("/ip-whitelist", {
        method: "POST",
        body: JSON.stringify({ ip, note: (ipWlNote?.value || "").trim() })
      });
      ipWlInput.value = "";
      if (ipWlNote) ipWlNote.value = "";
      setHubStatus(`IP ${ip} zur Whitelist hinzugefügt.`);
      await loadIpBans();
    } catch (err) {
      setHubStatus(err.message, true);
    }
  });

  const runHubBulk = async (action) => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    let reason = "";
    if (action === "ban") {
      const inp = window.prompt(`Sperrgrund für ${ids.length} Account(s):`, "Fair-Play-Verstoß");
      if (inp === null) return;
      reason = inp.trim();
    } else if (action === "delete") {
      if (!window.confirm(`${ids.length} ausgewählte Account(s) unwiderruflich löschen?`)) return;
    } else if (!window.confirm(`${ids.length} ausgewählte Account(s) kicken?`)) {
      return;
    }
    try {
      const res = await modFetch("/users/bulk", { method: "POST", body: JSON.stringify({ userIds: ids, action, reason }) });
      selectedIds.clear();
      setHubStatus(`Sammel-Aktion (${action}): ${res.processed} bearbeitet${res.skippedAdmins ? `, ${res.skippedAdmins} Admin(s) übersprungen` : ""}.`);
      await refreshCurrent();
    } catch (err) { setHubStatus(err.message, true); }
  };

  userSelectAll?.addEventListener("change", () => {
    usersBody.querySelectorAll("input[data-hub-user-id]").forEach((cb) => {
      if (cb.disabled) return;
      cb.checked = userSelectAll.checked;
      const uid = Number(cb.dataset.hubUserId);
      if (cb.checked) selectedIds.add(uid);
      else selectedIds.delete(uid);
    });
    syncBulkBar();
  });
  bulkKickBtn?.addEventListener("click", () => runHubBulk("kick"));
  bulkBanBtn?.addEventListener("click", () => runHubBulk("ban"));
  bulkDeleteBtn?.addEventListener("click", () => runHubBulk("delete"));

  cleanupBtn?.addEventListener("click", async () => {
    if (!window.confirm("Alle Nicht-Admin-Accounts mit 0 Partien, die älter als 30 Tage sind, löschen?")) return;
    try {
      const res = await modFetch("/users/cleanup-inactive", { method: "POST", body: JSON.stringify({ minAgeDays: 30 }) });
      setHubStatus(`${res.deletedCount} inaktive Accounts gelöscht.`);
      await refreshCurrent();
    } catch (err) { setHubStatus(err.message, true); }
  });

  seasonResetBtn?.addEventListener("click", async () => {
    const conf = window.prompt('Achtung: Setzt ALLE Spieler-Elos (Bullet/Blitz/Rapid) auf 1200 zurück! Tippe "RESET" zum Bestätigen:');
    if (conf !== "RESET") return;
    try {
      const res = await modFetch("/season-reset", { method: "POST", body: JSON.stringify({ confirm: "RESET" }) });
      setHubStatus(`Saison-Reset abgeschlossen (${res.usersReset} Accounts auf 1200).`);
      await refreshCurrent();
    } catch (err) { setHubStatus(err.message, true); }
  });

  settingsForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await modFetch("/settings", {
        method: "POST",
        body: JSON.stringify({
          announcement: (setAnnouncement?.value || "").trim(),
          registrationsPaused: Boolean(setRegPaused?.checked),
          maintenanceMode: Boolean(setMaintenance?.checked),
          globalChatDisabled: Boolean(setChatDisabled?.checked),
          antiCheatLevel: setAnticheatLevel?.value || "normal",
          maxAccountsPerIp: Number(setMaxAcc?.value || 1)
        })
      });
      setHubStatus(`Live-Einstellungen gespeichert${res.disconnected ? ` (${res.disconnected} Socket(s) getrennt)` : ""}.`);
      await checkServerHealth();
      await refreshCurrent();
    } catch (err) {
      setHubStatus(err.message, true);
    }
  });

  clearAnnBtn?.addEventListener("click", async () => {
    if (setAnnouncement) setAnnouncement.value = "";
    try {
      await modFetch("/settings", { method: "POST", body: JSON.stringify({ announcement: "" }) });
      setHubStatus("Ankündigungs-Banner entfernt.");
    } catch (err) {
      setHubStatus(err.message, true);
    }
  });

  auditFilterBtn?.addEventListener("click", () => loadAudit().catch((e) => setHubStatus(e.message, true)));
  auditAction?.addEventListener("change", () => loadAudit().catch((e) => setHubStatus(e.message, true)));
  auditSearch?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); loadAudit().catch((err) => setHubStatus(err.message, true)); }
  });
  auditExportBtn?.addEventListener("click", () => {
    const header = ["Zeitpunkt", "Aktion", "Ziel", "Details", "IP"];
    const lines = [header.map(csvCell).join(",")];
    for (const row of lastAuditItems) {
      lines.push([row.createdAt, row.action, row.target, row.details, row.adminIp].map(csvCell).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `terfens-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  window.addEventListener("terfens:auth-change", (e) => syncAuthState(e.detail?.user || null));
  if (window.TerfensAuth) syncAuthState(window.TerfensAuth.getUser());
  checkServerHealth();
})();
