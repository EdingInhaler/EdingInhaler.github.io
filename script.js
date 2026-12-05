/* =========================================================
   KONFIGURATION FÜR SUPABASE & TRACKING
========================================================= */
const TRACKER_CONFIG = {
  SUPABASE_URL: "https://eeefwmlwddvsluioeneg.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVlZWZ3bWx3ZGR2c2x1aW9lbmVnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0ODMwNDcsImV4cCI6MjExMjA1OTA0N30.NoQpc_wQPBCL5pnCawTJufGqqDT0erndRsGavxtC1uk",
  ANONYMIZE_IP: false // Auf true setzen, falls der letzte IP-Block gekürzt werden soll
};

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
        "Authorization": `Bearer ${TRACKER_CONFIG.SUPABASE_ANON_KEY}`, "Prefer": "return=minimal" }, body: JSON.stringify({ ip_address: ipToStore, country: geo.country, country_code: geo.countryCode, region: geo.region, city: geo.city, page: window.location.pathname \vert{}\vert{} "/", device, greeting_shown: greeting }) }); } catch (err) { console.warn("Tracker-Hinweis:", err); } }  async function fetchVisitorGeo() { try { const res = await fetch("https://ipwho.is/"); const data = await res.json(); if (data && data.success !== false && data.ip) { return { ip: data.ip, country: data.country \vert{}\vert{} "Unbekannt", countryCode: data.country_code \vert{}\vert{} "", region: data.region \vert{}\vert{} "", city: data.city \vert{}\vert{} "" }; } } catch (_) {}  const fallbackRes = await fetch("https://ipapi.co/json/"); const fb = await fallbackRes.json(); return { ip: fb.ip \vert{}\vert{} "Unbekannt", country: fb.country_name \vert{}\vert{} "Unbekannt", countryCode: fb.country_code \vert{}\vert{} "", region: fb.region \vert{}\vert{} "", city: fb.city \vert{}\vert{} "" }; }  function buildLocationGreeting(geo) { const code = (geo.countryCode \vert{}\vert{} "").toUpperCase(); const region = (geo.region \vert{}\vert{} "").toLowerCase(); const city = geo.city ? ` (${geo.city})` : "";

  if (code === "AT" && (region.includes("tirol") || region.includes("tyrol"))) {
    return `Servus aus der Nachbarschaft${city}! Schön, dass du auf terfens.me vorbeischaust.`;
  }
  if (code === "AT") {
    return `Servus nach ${geo.region \vert{}\vert{} "Österreich"}${city}! Herzlich willkommen in Terfens.`;
  }
  if (code === "DE" || code === "CH" || code === "LI" || code === "IT") {
    return `Grüß Gott und herzlich willkommen in Tirol! Viele Grüße nach ${geo.country}${city}.`;
  }
  return `Welcome to Terfens in Tyrol, Austria! Greetings to ${geo.country \vert{}\vert{} "your location"}${city}.`;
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
    <button
