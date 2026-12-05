const TRACKER_CONFIG = {
  SUPABASE_URL: "https://eeefwmlwddvsluioeneg.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVlZWZ3bWx3ZGR2c2x1aW9lbmVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0ODMwNDcsImV4cCI6MjExMjA1OTA0N30.NoQpc_wQPBCL5pnCawTJufGqqDT0erndRsGavxtC1uk",
  ANONYMIZE_IP: false
};

document.documentElement.classList.add("js-ready");

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initScrollReveal();
  initLocalImages();
  initWikimediaImages();
  initGalleryFilter();
  initLightbox();
  initBackToTop();
  initVisitorTracker();
});

/* ---------------------------------------------------------
   1. Besucher-Tracker & Standort-Begrüßung
--------------------------------------------------------- */
async function initVisitorTracker() {
  if (window.location.pathname.endsWith("admin.html")) return;
  if (localStorage.getItem("terfens-ignore-tracking") === "true") return;
  if (!TRACKER_CONFIG.SUPABASE_URL.startsWith("https://")) return;

  try {
    const geo = await fetchVisitorGeo();
    const greeting = buildLocationGreeting(geo);

    if (greeting && !sessionStorage.getItem("terfens-greeted")) {
      showGreetingBanner(greeting, geo);
      sessionStorage.setItem("terfens-greeted", "true");
    }

    const ipToStore = TRACKER_CONFIG.ANONYMIZE_IP ? anonymizeIp(geo.ip) : geo.ip;
    const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Mobil" : "Desktop";

    await fetch(`${TRACKER_CONFIG.SUPABASE_URL}/rest/v1/visitors`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": TRACKER_CONFIG.SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${TRACKER_CONFIG.SUPABASE_ANON_KEY}`,
        "Prefer": "return=minimal"
      },
      body: JSON.stringify({
        ip_address: ipToStore,
        country: geo.country,
        country_code: geo.countryCode,
        region: geo.region,
        city: geo.city,
        page: window.location.pathname || "/",
        device,
        greeting_shown: greeting
      })
    });
  } catch (err) {
    console.warn("Tracker-Hinweis:", err);
  }
}

async function fetchWithTimeout(url, ms = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchVisitorGeo() {
  try {
    const res = await fetchWithTimeout("https://ipwho.is/");
    const data = await res.json();
    if (data && data.success !== false && data.ip) {
      return {
        ip: data.ip,
        country: data.country || "Unbekannt",
        countryCode: data.country_code || "",
        region: data.region || "",
        city: data.city || ""
      };
    }
  } catch (_) {}

  const fallbackRes = await fetchWithTimeout("https://ipapi.co/json/");
  const fb = await fallbackRes.json();
  return {
    ip: fb.ip || "Unbekannt",
    country: fb.country_name || "Unbekannt",
    countryCode: fb.country_code || "",
    region: fb.region || "",
    city: fb.city || ""
  };
}

function buildLocationGreeting(geo) {
  const code = (geo.countryCode || "").toUpperCase();
  const region = (geo.region || "").toLowerCase();
  const city = geo.city ? ` (${geo.city})` : "";

  if (code === "AT" && (region.includes("tirol") || region.includes("tyrol"))) {
    return `Servus aus der Nachbarschaft${city}! Schön, dass du auf terfens.me vorbeischaust.`;
  }
  if (code === "AT") {
    return `Servus nach ${geo.region || "Österreich"}${city}! Herzlich willkommen in Terfens.`;
  }
  if (code === "DE" || code === "CH" || code === "LI" || code === "IT") {
    return `Grüß Gott und herzlich willkommen in Tirol! Viele Grüße nach ${geo.country}${city}.`;
  }
  return `Welcome to Terfens in Tyrol, Austria! Greetings to ${geo.country || "your location"}${city}.`;
}

function showGreetingBanner(message, geo) {
  const banner = document.createElement("div");
  banner.className = "geo-banner";
  banner.setAttribute("role", "status");
  const locationTag = [geo.city, geo.region, geo.country].filter(Boolean).join(" · ");

  banner.innerHTML = `
    <div class="geo-banner-body">
      <span class="geo-banner-tag">Standort erkannt${locationTag ? ": " + escapeHtml(locationTag) : ""}</span>
      <p>${escapeHtml(message)}</p>
    </div>
    <button type="button" class="geo-banner-close" aria-label="Nachricht schließen">&times;</button>
  `;

  document.body.appendChild(banner);
  requestAnimationFrame(() => banner.classList.add("is-visible"));

  banner.querySelector(".geo-banner-close").addEventListener("click", () => {
    banner.classList.remove("is-visible");
    setTimeout(() => banner.remove(), 250);
  });
}

function anonymizeIp(ip) {
  if (!ip) return "Unbekannt";
  if (ip.includes(".")) return ip.replace(/\.\d+$/, ".0");
  if (ip.includes(":")) return ip.replace(/:[^:]+$/, ":0000");
  return ip;
}

/* ---------------------------------------------------------
   2. Dark- / Light-Mode Umschalter
--------------------------------------------------------- */
function initTheme() {
  const root = document.documentElement;
  const toggleBtn = document.getElementById("theme-toggle");
  const savedTheme = localStorage.getItem("terfens-theme");
  const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;

  applyTheme(savedTheme || (prefersLight ? "light" : "dark"));

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      applyTheme(next);
      localStorage.setItem("terfens-theme", next);
    });
  }

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    if (!toggleBtn) return;
    const isLight = theme === "light";
    toggleBtn.setAttribute("aria-label", isLight ? "Zu Dunkelmodus wechseln" : "Zu Hellmodus wechseln");
    toggleBtn.innerHTML = isLight
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>Dunkel</span>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg><span>Hell</span>`;
  }
}

/* ---------------------------------------------------------
   3. Sanfte Scroll-Animationen
--------------------------------------------------------- */
function initScrollReveal() {
  const elements = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    elements.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );

  elements.forEach((el) => observer.observe(el));
}

/* ---------------------------------------------------------
   4. Lokale Bilder & parallele Wikimedia-Commons-Suche
--------------------------------------------------------- */
function initLocalImages() {
  document.querySelectorAll(".img-frame img[src]").forEach((img) => {
    const frame = img.closest(".img-frame");
    if (!frame || !img.getAttribute("src")) return;
    if (img.complete && img.naturalWidth > 0) {
      frame.classList.add("is-loaded");
    } else {
      img.addEventListener("load", () => frame.classList.add("is-loaded"));
    }
  });
}

function stripHtml(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

async function queryWikimediaPool(query) {
  const excludeRegex = /wappen|coat[_\s-]?of[_\s-]?arms|map|karte|locator|flag|logo|diagram|plan|grundriss|stadtplan|gemeindewappen|bezirk|seal|emblem|kriegerdenkmal|denkmal|gedenktafel|friedhof|grabstein|plaque|memorial|inschrift/i;
  const encodedQuery = encodeURIComponent(`filetype:bitmap ${query}`);
  const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodedQuery}&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1200&format=json&origin=*`;

  const response = await fetch(endpoint);
  if (!response.ok) return [];
  const data = await response.json();
  const pages = Object.values(data?.query?.pages || {});

  return pages
    .filter((page) => {
      const info = page.imageinfo?.[0];
      if (!info || !info.thumburl) return false;
      if (excludeRegex.test(page.title || "")) return false;
      if (!["image/jpeg", "image/png", "image/webp"].includes(info.mime)) return false;
      if ((info.width || 0) < 500 || (info.height || 0) < 300) return false;
      return true;
    })
    .map((page) => {
      const info = page.imageinfo[0];
      const meta = info.extmetadata || {};
      const rawArtist = stripHtml(meta.Artist?.value || "");
      return {
        thumbUrl: info.thumburl,
        fullUrl: info.url || info.thumburl,
        sourceUrl: info.descriptionurl || "https://commons.wikimedia.org",
        artist: rawArtist.length > 48 ? rawArtist.slice(0, 45) + "…" : rawArtist || "Wikimedia Commons",
        license: stripHtml(meta.LicenseShortName?.value || "CC-Lizenz")
      };
    });
}

async function initWikimediaImages() {
  const images = Array.from(document.querySelectorAll("img[data-wiki-query]:not([src])"));
  if (!images.length) return;

  // Alle Suchanfragen parallel ausführen
  const uniqueQueries = new Set();
  images.forEach((img) => {
    if (img.dataset.wikiQuery) uniqueQueries.add(img.dataset.wikiQuery);
    if (img.dataset.wikiFallback) uniqueQueries.add(img.dataset.wikiFallback);
  });

  const queryCache = new Map();
  await Promise.all(
    Array.from(uniqueQueries).map(async (q) => {
      try {
        queryCache.set(q, await queryWikimediaPool(q));
      } catch (_) {
        queryCache.set(q, []);
      }
    })
  );

  const usedUrls = new Set();

  images.forEach((img) => {
    const frame = img.closest(".img-frame");
    if (!frame) return;

    const primaryPool = queryCache.get(img.dataset.wikiQuery) || [];
    const fallbackPool = queryCache.get(img.dataset.wikiFallback) || [];
    const pool = primaryPool.length > 0 ? primaryPool : fallbackPool;
    const index = parseInt(img.dataset.wikiIndex || "0", 10);

    if (!pool.length) {
      const hint = frame.querySelector(".img-placeholder-hint");
      if (hint) hint.innerHTML = `<strong>${escapeHtml(img.alt || "Ansicht aus Terfens")}</strong>`;
      return;
    }

    const unused = pool.filter((p) => !usedUrls.has(p.thumbUrl));
    const candidates = unused.length > 0 ? unused : pool;
    const photo = candidates[index % candidates.length] || candidates[0];
    usedUrls.add(photo.thumbUrl);

    img.dataset.fullUrl = photo.fullUrl;
    img.dataset.artist = photo.artist;
    img.dataset.license = photo.license;
    img.dataset.sourceUrl = photo.sourceUrl;

    img.onload = () => frame.classList.add("is-loaded");
    img.src = photo.thumbUrl;

    const container = frame.parentElement;
    let creditEl = container.querySelector(".photo-credit");
    if (!creditEl) {
      creditEl = document.createElement("div");
      creditEl.className = "photo-credit";
      frame.insertAdjacentElement("afterend", creditEl);
    }
    creditEl.innerHTML = `Foto: ${escapeHtml(photo.artist)} · <a href="${photo.sourceUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(photo.license)} (Wikimedia)</a>`;
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---------------------------------------------------------
   5. Galerie-Filter & Lightbox
--------------------------------------------------------- */
function initGalleryFilter() {
  const filterButtons = document.querySelectorAll(".filter-btn");
  const cards = document.querySelectorAll(".photo-card[data-category]");
  if (!filterButtons.length || !cards.length) return;

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const selected = btn.dataset.filter;
      filterButtons.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");

      cards.forEach((card) => {
        const matches = selected === "all" || card.dataset.category === selected;
        card.classList.toggle("is-hidden", !matches);
      });
    });
  });
}

function initLightbox() {
  const frames = document.querySelectorAll(".img-frame");
  if (!frames.length) return;

  const lightbox = document.createElement("div");
  lightbox.className = "lightbox";
  lightbox.setAttribute("role", "dialog");
  lightbox.setAttribute("aria-modal", "true");
  lightbox.setAttribute("aria-label", "Bildansicht vergrößert");
  lightbox.innerHTML = `
    <button type="button" class="lightbox-btn lightbox-close" aria-label="Schließen (ESC)">&times;</button>
    <button type="button" class="lightbox-btn lightbox-prev" aria-label="Vorheriges Bild">&#8249;</button>
    <div class="lightbox-content">
      <img class="lightbox-img" src="" alt="">
      <div class="lightbox-meta">
        <h3 class="lightbox-title"></h3>
        <p class="lightbox-desc"></p>
        <div class="lightbox-credit"></div>
      </div>
    </div>
    <button type="button" class="lightbox-btn lightbox-next" aria-label="Nächstes Bild">&#8250;</button>
  `;
  document.body.appendChild(lightbox);

  const lbImg = lightbox.querySelector(".lightbox-img");
  const lbTitle = lightbox.querySelector(".lightbox-title");
  const lbDesc = lightbox.querySelector(".lightbox-desc");
  const lbCredit = lightbox.querySelector(".lightbox-credit");
  const closeBtn = lightbox.querySelector(".lightbox-close");
  const prevBtn = lightbox.querySelector(".lightbox-prev");
  const nextBtn = lightbox.querySelector(".lightbox-next");

  let activeItems = [];
  let currentIndex = 0;
  let lastFocusedEl = null;

  frames.forEach((frame) => {
    const badge = document.createElement("span");
    badge.className = "zoom-badge";
    badge.textContent = "Vergrößern";
    frame.appendChild(badge);

    frame.addEventListener("click", () => {
      if (!frame.classList.contains("is-loaded")) return;
      activeItems = getVisibleLoadedFrames();
      const idx = activeItems.indexOf(frame);
      if (idx === -1) return;
      lastFocusedEl = document.activeElement;
      openAt(idx);
    });
  });

  function getVisibleLoadedFrames() {
    return Array.from(document.querySelectorAll(".img-frame.is-loaded")).filter((frame) => {
      const parentCard = frame.closest(".photo-card");
      return !parentCard || !parentCard.classList.contains("is-hidden");
    });
  }

  function openAt(index) {
    currentIndex = (index + activeItems.length) % activeItems.length;
    const frame = activeItems[currentIndex];
    const img = frame.querySelector("img");
    const card = frame.closest(".photo-card, .timeline-item, .hero");

    const title = card?.querySelector("h3, h1")?.textContent?.trim() || img.alt || "Terfens in Tirol";
    const desc = card?.querySelector(".photo-caption p, .timeline-item p")?.textContent?.trim() || "";

    lbImg.src = img.dataset.fullUrl || img.src;
    lbImg.alt = img.alt || title;
    lbTitle.textContent = `${title} (${currentIndex + 1} / ${activeItems.length})`;
    lbDesc.textContent = desc;

    if (img.dataset.artist) {
      lbCredit.innerHTML = `Foto: ${escapeHtml(img.dataset.artist)} · <a href="${img.dataset.sourceUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(img.dataset.license)} auf Wikimedia Commons</a>`;
    } else {
      lbCredit.textContent = "";
    }

    const showArrows = activeItems.length > 1;
    prevBtn.style.display = showArrows ? "flex" : "none";
    nextBtn.style.display = showArrows ? "flex" : "none";

    lightbox.classList.add("is-open");
    document.body.style.overflow = "hidden";
    closeBtn.focus();
  }

  function closeLightbox() {
    lightbox.classList.remove("is-open");
    document.body.style.overflow = "";
    lbImg.src = "";
    if (lastFocusedEl) lastFocusedEl.focus();
  }

  closeBtn.addEventListener("click", closeLightbox);
  prevBtn.addEventListener("click", () => openAt(currentIndex - 1));
  nextBtn.addEventListener("click", () => openAt(currentIndex + 1));

  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox || e.target === lightbox.querySelector(".lightbox-content")) {
      closeLightbox();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (!lightbox.classList.contains("is-open")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") openAt(currentIndex - 1);
    if (e.key === "ArrowRight") openAt(currentIndex + 1);
  });
}

function initBackToTop() {
  const btn = document.getElementById("back-to-top");
  if (!btn) return;
  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}
