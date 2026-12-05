document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initScrollReveal();
  initWikimediaImages();
  initGalleryFilter();
  initLightbox();
  initBackToTop();
});

/* ---------------------------------------------------------
   1. Dark- / Light-Mode Umschalter (mit localStorage)
--------------------------------------------------------- */
function initTheme() {
  const root = document.documentElement;
  const toggleBtn = document.getElementById("theme-toggle");
  const savedTheme = localStorage.getItem("terfens-theme");
  const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;

  const initialTheme = savedTheme || (prefersLight ? "light" : "dark");
  applyTheme(initialTheme);

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const current = root.getAttribute("data-theme") === "light" ? "light" : "dark";
      const next = current === "light" ? "dark" : "light";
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
   2. Sanfte Scroll-Animationen (IntersectionObserver)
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
    { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
  );

  elements.forEach((el) => observer.observe(el));
}

/* ---------------------------------------------------------
   3. Wikimedia Commons API (Hochauflösende Fotos + Lizenz)
--------------------------------------------------------- */
function stripHtml(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
}

async function fetchWikimediaPhoto(query, preferredIndex, usedUrls) {
  const excludeRegex = /wappen|coat[_\s-]?of[_\s-]?arms|map|karte|locator|flag|logo|diagram|plan|grundriss|stadtplan|gemeindewappen|bezirk|seal|emblem/i;
  const encodedQuery = encodeURIComponent(`filetype:bitmap ${query}`);
  const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodedQuery}&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1400&format=json&origin=*`;

  const response = await fetch(endpoint);
  if (!response.ok) return null;
  const data = await response.json();
  const pages = Object.values(data?.query?.pages || {});

  const validPhotos = pages.filter((page) => {
    const info = page.imageinfo?.[0];
    if (!info || !info.thumburl) return false;
    if (excludeRegex.test(page.title || "")) return false;
    if (!["image/jpeg", "image/png", "image/webp"].includes(info.mime)) return false;
    if ((info.width || 0) < 500 || (info.height || 0) < 300) return false;
    return true;
  });

  if (validPhotos.length === 0) return null;

  // Bevorzuge unbenutzte Bilder auf derselben Seite
  const unused = validPhotos.filter((p) => !usedUrls.has(p.imageinfo[0].thumburl));
  const pool = unused.length > 0 ? unused : validPhotos;
  const chosen = pool[preferredIndex % pool.length] || pool[0];
  const info = chosen.imageinfo[0];
  const meta = info.extmetadata || {};

  usedUrls.add(info.thumburl);

  const rawArtist = stripHtml(meta.Artist?.value || "");
  const artist = rawArtist.length > 48 ? rawArtist.slice(0, 45) + "…" : rawArtist || "Wikimedia Commons";
  const license = stripHtml(meta.LicenseShortName?.value || "CC-Lizenz");

  return {
    thumbUrl: info.thumburl,
    fullUrl: info.url || info.thumburl,
    sourceUrl: info.descriptionurl || "https://commons.wikimedia.org",
    artist,
    license,
  };
}

async function initWikimediaImages() {
  const images = document.querySelectorAll("img[data-wiki-query]");
  const usedUrls = new Set();

  for (const img of images) {
    const frame = img.closest(".img-frame");
    if (!frame) continue;
    frame.classList.add("missing");

    const primaryQuery = img.dataset.wikiQuery;
    const fallbackQuery = img.dataset.wikiFallback;
    const index = parseInt(img.dataset.wikiIndex || "0", 10);

    try {
      let photo = await fetchWikimediaPhoto(primaryQuery, index, usedUrls);
      if (!photo && fallbackQuery) {
        photo = await fetchWikimediaPhoto(fallbackQuery, index, usedUrls);
      }

      if (photo) {
        img.dataset.fullUrl = photo.fullUrl;
        img.dataset.artist = photo.artist;
        img.dataset.license = photo.license;
        img.dataset.sourceUrl = photo.sourceUrl;

        img.onload = () => {
          frame.classList.remove("missing");
          frame.classList.add("is-loaded");
        };
        img.src = photo.thumbUrl;

        // Lizenz- und Fotografenhinweis unter dem Bild einfügen
        const container = frame.parentElement;
        let creditEl = container.querySelector(".photo-credit");
        if (!creditEl) {
          creditEl = document.createElement("div");
          creditEl.className = "photo-credit";
          frame.insertAdjacentElement("afterend", creditEl);
        }
        creditEl.innerHTML = `Foto: ${escapeHtml(photo.artist)} · <a href="${photo.sourceUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(photo.license)} (Wikimedia)</a>`;
      }
    } catch (err) {
      console.warn("Wikimedia-Bild konnte nicht geladen werden:", err);
    }
  }
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---------------------------------------------------------
   4. Kategorie-Filter in galerie.html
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

/* ---------------------------------------------------------
   5. Tastaturbedienbare Lightbox
--------------------------------------------------------- */
function initLightbox() {
  const frames = document.querySelectorAll(".img-frame");
  if (!frames.length) return;

  // Lightbox-Overlay im DOM erstellen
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

  // Zoom-Hinweis an jedes Bild-Frame anhängen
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

/* ---------------------------------------------------------
   6. „Nach oben“-Button im Footer
--------------------------------------------------------- */
function initBackToTop() {
  const btn = document.getElementById("back-to-top");
  if (!btn) return;
  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
        }
