# terfens.me

Unabhängige, statische Informationswebsite über die Gemeinde **Terfens** im Tiroler Inntal (Bezirk Schwaz, Österreich).

## Seitenstruktur

- `index.html` – Startseite mit Panorama, Kennzahlen, Ausflugszielen, Anreise-/ÖPNV-Links (VVT SmartRide / ÖBB Scotty), Zwei-Klick-Wetter und 8-POI-Zwei-Klick-Karte inkl. `?poi=`-Deep-Links
- `ortsteile.html` – Ortsteile & Leben mit 6 filterbaren Siedlungsräumen (inkl. Karten-Deep-Links), Vereinen, Brauchtum und Gemeindewappen
- `ausfluege.html` – Filterbare Spazier-, Wander- und Radtouren rund um Terfens inkl. Karten-Deep-Links, saisonalem „Terfens im Jahreslauf“, ÖPNV-Verbindungen und Zwei-Klick-Wetter-Widget (Open-Meteo)
- `geschichte.html` – Chronik von Terfens mit Epochen-Schnellnavigation und Scroll-Spy
- `galerie.html` – Filterbare Fotogalerie mit Split-Feature-Karte, URL-Hash-Filtern und tastatur-/touchbedienbarer Lightbox
- `impressum.html` – Offenlegung gemäß § 25 MedienG sowie freiwillige Angaben gemäß § 5 ECG
- `datenschutz.html` – DSGVO- & TKG-2021-konforme Datenschutzerklärung inkl. 1-Klick-Opt-out
- `404.html` – Benutzerdefinierte Fehlerseite für GitHub Pages
- `offline.html` – Dedizierte Offline-Fallback-Seite für den Service Worker
- `admin.html` & `admin.js` – Passwortgeschützte Besucher-Übersicht (Supabase RPC, KPI-Karten, lokale 14-Tage-/Top-Seiten-Balkendiagramme, Filter, CSV-Export mit Formula-Injection-Schutz)
- `theme-init.js` – CSP-konforme Theme-Initialisierung ohne Inline-Skripte

## Lokale Entwicklung & Prüfung

Da die Seite ohne Build-Schritt aus reinem HTML, CSS und JavaScript besteht, genügt ein lokaler HTTP-Server im Repository-Wurzelverzeichnis:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Die automatische Struktur-, Asset-, Bildbudget-, Kontrast-, Manifest- und Logikprüfung lässt sich lokal mit Node.js 22 ausführen:

```bash
node .github/scripts/check.mjs
```

## Bilder & Medien

Alle Fotografien stammen von [Wikimedia Commons](https://commons.wikimedia.org) und stehen unter freien Creative-Commons-Lizenzen bzw. sind gemeinfrei (Public Domain). Sie werden optimiert als lokale WebP-Dateien (`640w` / `1280w` / `1600w`) unter `assets/img/` ausgeliefert (mit automatisierter Größenbudget-Prüfung in CI); Urheber, konkrete Lizenz und Link zur Originaldatei stehen direkt unter jedem Bild sowie in der Lightbox. Zusätzlich liegen in `assets/img/` die Social-Vorschau (`og-terfens.jpg`) sowie die PWA- und Apple-Touch-Icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`).

## Datenschutz, PWA & Sicherheitshinweise

- **Strikte Content-Security-Policy (CSP):** Alle Seiten setzen eine CSP ohne `'unsafe-inline'` sowie strikte `Referrer-Policy`-Header (`strict-origin-when-cross-origin` bzw. `no-referrer` im Admin-Bereich).
- **Zwei-Klick-Schutz:** OpenStreetMap (`index.html`), Open-Meteo (`index.html`, `ausfluege.html`) und externe IP-Regionserkennung (`ipwho.is` / `ipapi.co`) werden erst nach aktivem Nutzerklick geladen; die Orts-Auswahl (`?poi=…`) auf der Karte ändert Vorschau und Koordinaten vorab rein lokal.
- **Datensparsame Statistik:** Beim bloßen Seitenaufruf findet kein automatischer IP-Geo-Abruf statt; freiwillige IP-Checks werden sofort anonymisiert (`ANONYMIZE_IP: true`, IPv4 `/24` bzw. IPv6 `/48`), `localStorage`/`sessionStorage` speichern keine ungekürzten IPs. Auf `localhost`/`127.0.0.1` sowie auf `impressum.html`, `datenschutz.html`, `404.html`, `offline.html` und `admin.html` (auch ohne `.html`-Endung) ist die Statistik vollständig deaktiviert.
- **Gestaltung & Typografie:** Ruhiges alpines Editorial-Design mit selbst gehosteten WOFF2-Schriftarten (*Fraunces* & *Plus Jakarta Sans* unter `assets/fonts/`, null externe Font-CDNs), Split-Hero und warmen Schiefer-/Kalkstein-Farbwelten im Dunkel- und Hellmodus (WCAG 2.1 AA geprüft).
- **Offline-Unterstützung (PWA):** `manifest.webmanifest` (mit getrennten `any`/`maskable`-Icons) und `sw.js` (`terfens-static-v5`) cachen ausschließlich statische öffentliche Seiten (inkl. `ortsteile.html` und `offline.html`), lokale Schriftarten und Bilder; `admin.html` (`/admin`) sowie externe APIs bleiben unberührt.
- **Hinweis zu `admin.html` / Supabase:** Die Besucher-Abfrage nutzt aktuell die Supabase-RPC-Funktionen `get_visitors` und `delete_visitors` mit Passwort-Parameter (`admin_pw` / `target_id`). Mittelfristig empfiehlt sich eine Umstellung auf **Supabase Auth** (E-Mail/Passwort mit JWT und Row-Level-Security-Policies).