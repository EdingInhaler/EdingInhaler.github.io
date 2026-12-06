function csvCell(val) {
  const raw = String(val ?? "");
  const isNegativeNumber = /^-?\d+(?:\.\d+)?$/.test(raw);
  const needsFormulaEscape = !isNegativeNumber && /^(?:[=+\-@\t\r]|[\s\u0000-\u001F]+[=+\-@])/.test(raw);
  const safe = needsFormulaEscape ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("admin-login-form");
  const pwInput = document.getElementById("admin-pw");
  const loadBtn = document.getElementById("load-btn");
  const clearAllBtn = document.getElementById("clear-all-btn");
  const ignoreSelfBtn = document.getElementById("ignore-self-btn");
  const statusMsg = document.getElementById("status-msg");
  const kpiWrap = document.getElementById("admin-kpis");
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
    filterWrap.classList.toggle("is-hidden", !visible);
    tableContainer.classList.toggle("is-hidden", !visible);
  }

  function updateIgnoreBtn() {
    const ignored = getStore(window.localStorage, "terfens-ignore-tracking") === "true";
    ignoreSelfBtn.setAttribute("aria-pressed", String(ignored));
    ignoreSelfBtn.textContent = ignored
      ? "Eigenes Gerät: Ignoriert (Aktivieren)"
      : "Eigenes Gerät: Wird gezählt (Ignorieren)";
  }
  updateIgnoreBtn();

  ignoreSelfBtn.addEventListener("click", () => {
    const next = getStore(window.localStorage, "terfens-ignore-tracking") !== "true";
    setStore(window.localStorage, "terfens-ignore-tracking", String(next));
    if (next) {
      removeStore(window.sessionStorage, "terfens-geo-cache");
      removeStore(window.sessionStorage, "terfens-banner-dismissed");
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
