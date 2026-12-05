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

async function initVisitorTracker() {
  if (window.location.pathname.endsWith("admin.html")) return;
  if (localStorage.getItem("terfens-ignore-tracking") === "true") return;
  try {
    const geo = await fetchVisitorGeo();
    const greeting = buildLocationGreeting(geo);
    if (greeting && !sessionStorage.getItem("terfens-greeted")) {
      showGreetingBanner(greeting, geo);
      sessionStorage.setItem("terfens-greeted", "true");
    }
    const ipToStore = TRACKER_CONFIG.ANONYMIZE_IP ? geo.ip.replace(/\.\d+$/, ".0") : geo.ip;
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
  } catch (e) { console.warn(e); }
}

async function fetchVisitorGeo() {
  try {
    const r = await fetch("https://ipwho.is/");
    const d = await r.json();
    if (d && d.success !== false && d.ip) {
      return { ip: d.ip, country: d.country || "Unbekannt", countryCode: d.country_code || "", region: d.region || "", city: d.city || "" };
    }
  } catch (_) {}
  const r2 = await fetch("https://ipapi.co/json/");
  const f = await r2.json();
  return { ip: f.ip || "Unbekannt", country: f.country_name || "Unbekannt", countryCode: f.country_code || "", region: f.region || "", city: f.city || "" };
}

function buildLocationGreeting(geo) {
  const code = (geo.countryCode || "").toUpperCase();
  const region = (geo.region || "").toLowerCase();
  const city = geo.city ? ` (${geo.city})` : "";
  if (code === "AT" && (region.includes("tirol") || region.includes("tyrol"))) return `Servus aus der Nachbarschaft${city}! Schön, dass du auf terfens.me vorbeischaust.`;
  if (code === "AT") return `Servus nach ${geo.region || "Österreich"}${city}! Herzlich willkommen in Terfens.`;
  if (["DE", "CH", "LI", "IT"].includes(code)) return `Grüß Gott und herzlich willkommen in Tirol! Viele Grüße nach ${geo.country}${city}.`;
  return `Welcome to Terfens in Tyrol, Austria! Greetings to ${geo.country || "your location"}${city}.`;
}

function showGreetingBanner(message, geo) {
  const banner = document.createElement("div");
  banner.className = "geo-banner";
  const tag = [geo.city, geo.region, geo.country].filter(Boolean).join(" · ");
  banner.innerHTML = `<div class="geo-banner-body"><span class="geo-banner-tag">Standort erkannt${tag ? ": " + escapeHtml(tag) : ""}</span><p>${escapeHtml(message)}</p></div><button type="button" class="geo-banner-close" aria-label="Schließen">&times;</button>`;
  document.body.appendChild(banner);
  requestAnimationFrame(() => banner.classList.add("is-visible"));
  banner.querySelector(".geo-banner-close").addEventListener("click", () => { banner.classList.remove("is-visible"); setTimeout(() => banner.remove(), 250); });
}

function initTheme() {
  const root = document.documentElement;
  const btn = document.getElementById("theme-toggle");
  const saved = localStorage.getItem("terfens-theme");
  const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
  const apply = (t) => {
    root.setAttribute("data-theme", t);
    if (!btn) return;
    btn.innerHTML = t === "light"
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>Dunkel</span>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg><span>Hell</span>`;
  };
  apply(saved || (prefersLight ? "light" : "dark"));
  if (btn) btn.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    apply(next);
    localStorage.setItem("terfens-theme", next);
  });
}

function initScrollReveal() {
  const els = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) { els.forEach(el => el.classList.add("is-visible")); return; }
  const obs = new IntersectionObserver((entries, o) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("is-visible"); o.unobserve(e.target); } });
  }, { threshold: 0.08 });
  els.forEach(el => obs.observe(el));
}

function initLocalImages() {
  document.querySelectorAll(".img-frame img[src]").forEach(img => {
    const frame = img.closest(".img-frame");
    if (!frame || !img.getAttribute("src")) return;
    if (img.complete && img.naturalWidth > 0) frame.classList.add("is-loaded");
    else img.addEventListener("load", () => frame.classList.add("is-loaded"));
  });
}

function stripHtml(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

async function queryWikimediaPool(query) {
  const exclude = /wappen|coat[_\s-]?of[_\s-]?arms|map|karte|locator|flag|logo|diagram|plan|grundriss|stadtplan|gemeindewappen|bezirk|seal|emblem|kriegerdenkmal|denkmal|gedenktafel|friedhof|grabstein|plaque|memorial|inschrift/i;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent("filetype:bitmap " + query)}&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1200&format=json&origin=*`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return Object.values(data?.query?.pages || {})
    .filter(p => {
      const info = p.imageinfo?.[0];
      return info && info.thumburl && !exclude.test(p.title || "") && ["image/jpeg", "image/png", "image/webp"].includes(info.mime) && (info.width || 0) >= 500 && (info.height || 0) >= 300;
    })
    .map(p => {
      const info = p.imageinfo[0];
      const meta = info.extmetadata || {};
      const artist = stripHtml(meta.Artist?.value || "");
      return {
        thumbUrl: info.thumburl,
        fullUrl: info.url || info.thumburl,
        sourceUrl: info.descriptionurl || "https://commons.wikimedia.org",
        artist: artist.length > 48 ? artist.slice(0, 45) + "…" : artist || "Wikimedia Commons",
        license: stripHtml(meta.LicenseShortName?.value || "CC-Lizenz")
      };
    });
}

async function initWikimediaImages() {
  const images = Array.from(document.querySelectorAll("img[data-wiki-query]:not([src])"));
  if (!images.length) return;
  const queries = new Set();
  images.forEach(img => { if (img.dataset.wikiQuery) queries.add(img.dataset.wikiQuery); if (img.dataset.wikiFallback) queries.add(img.dataset.wikiFallback); });
  const cache = new Map();
  await Promise.all(Array.from(queries).map(async q => { try { cache.set(q, await queryWikimediaPool(q)); } catch (_) { cache.set(q, []); } }));
  const used = new Set();
  images.forEach(img => {
    const frame = img.closest(".img-frame");
    if (!frame) return;
    const p1 = cache.get(img.dataset.wikiQuery) || [];
    const p2 = cache.get(img.dataset.wikiFallback) || [];
    const pool = p1.length ? p1 : p2;
    const idx = parseInt(img.dataset.wikiIndex || "0", 10);
    if (!pool.length) {
      const hint = frame.querySelector(".img-placeholder-hint");
      if (hint) hint.innerHTML = `<strong>${escapeHtml(img.alt || "Terfens in Tirol")}</strong>`;
      return;
    }
    const unused = pool.filter(x => !used.has(x.thumbUrl));
    const list = unused.length ? unused : pool;
    const photo = list[idx % list.length] || list[0];
    used.add(photo.thumbUrl);
    img.dataset.fullUrl = photo.fullUrl;
    img.dataset.artist = photo.artist;
    img.dataset.license = photo.license;
    img.dataset.sourceUrl = photo.sourceUrl;
    img.onload = () => frame.classList.add("is-loaded");
    img.src = photo.thumbUrl;
    let credit = frame.parentElement.querySelector(".photo-credit");
    if (!credit) { credit = document.createElement("div"); credit.className = "photo-credit"; frame.insertAdjacentElement("afterend", credit); }
    credit.innerHTML = `Foto: ${escapeHtml(photo.artist)} · <a href="${photo.sourceUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(photo.license)} (Wikimedia)</a>`;
  });
}

function initGalleryFilter() {
  const btns = document.querySelectorAll(".filter-btn");
  const cards = document.querySelectorAll(".photo-card[data-category]");
  if (!btns.length || !cards.length) return;
  btns.forEach(btn => btn.addEventListener("click", () => {
    const f = btn.dataset.filter;
    btns.forEach(b => { b.classList.remove("active"); b.setAttribute("aria-pressed", "false"); });
    btn.classList.add("active");
    btn.setAttribute("aria-pressed", "true");
    cards.forEach(c => c.classList.toggle("is-hidden", f !== "all" && c.dataset.category !== f));
  }));
}

function initLightbox() {
  const frames = document.querySelectorAll(".img-frame");
  if (!frames.length) return;
  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.innerHTML = `<button type="button" class="lightbox-btn lightbox-close">&times;</button><button type="button" class="lightbox-btn lightbox-prev">&#8249;</button><div class="lightbox-content"><img class="lightbox-img" src="" alt=""><div class="lightbox-meta"><h3 class="lightbox-title"></h3><p class="lightbox-desc"></p><div class="lightbox-credit"></div></div></div><button type="button" class="lightbox-btn lightbox-next">&#8250;</button>`;
  document.body.appendChild(lb);
  const lbImg = lb.querySelector(".lightbox-img"), lbTitle = lb.querySelector(".lightbox-title"), lbDesc = lb.querySelector(".lightbox-desc"), lbCredit = lb.querySelector(".lightbox-credit");
  const closeBtn = lb.querySelector(".lightbox-close"), prevBtn = lb.querySelector(".lightbox-prev"), nextBtn = lb.querySelector(".lightbox-next");
  let items = [], cur = 0;
  frames.forEach(frame => {
    const b = document.createElement("span"); b.className = "zoom-badge"; b.textContent = "Vergrößern"; frame.appendChild(b);
    frame.addEventListener("click", () => {
      if (!frame.classList.contains("is-loaded")) return;
      items = Array.from(document.querySelectorAll(".img-frame.is-loaded")).filter(f => !f.closest(".photo-card")?.classList.contains("is-hidden"));
      const i = items.indexOf(frame);
      if (i !== -1) openAt(i);
    });
  });
  function openAt(i) {
    cur = (i + items.length) % items.length;
    const frame = items[cur], img = frame.querySelector("img"), card = frame.closest(".photo-card,.timeline-item,.hero");
    lbImg.src = img.dataset.fullUrl || img.src;
    lbTitle.textContent = `${card?.querySelector("h3,h1")?.textContent?.trim() || img.alt || "Terfens"} (${cur + 1} / ${items.length})`;
    lbDesc.textContent = card?.querySelector(".photo-caption p,.timeline-item p")?.textContent?.trim() || "";
    lbCredit.innerHTML = img.dataset.artist ? `Foto: ${escapeHtml(img.dataset.artist)} · <a href="${img.dataset.sourceUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(img.dataset.license)} (Wikimedia)</a>` : "";
    prevBtn.style.display = nextBtn.style.display = items.length > 1 ? "flex" : "none";
    lb.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }
  function close() { lb.classList.remove("is-open"); document.body.style.overflow = ""; lbImg.src = ""; }
  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", () => openAt(cur - 1));
  nextBtn.addEventListener("click", () => openAt(cur + 1));
  lb.addEventListener("click", e => { if (e.target === lb || e.target === lb.querySelector(".lightbox-content")) close(); });
  document.addEventListener("keydown", e => { if (!lb.classList.contains("is-open")) return; if (e.key === "Escape") close(); if (e.key === "ArrowLeft") openAt(cur - 1); if (e.key === "ArrowRight") openAt(cur + 1); });
}

function initBackToTop() {
  const btn = document.getElementById("back-to-top");
  if (btn) btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

function escapeHtml(str) {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
