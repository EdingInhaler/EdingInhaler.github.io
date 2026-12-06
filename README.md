# terfens.me

Unabhängige, statische Informationswebsite über die Gemeinde **Terfens** im Tiroler Inntal (Bezirk Schwaz, Österreich).

## Seitenstruktur

- `index.html` – Startseite mit Panorama, Kennzahlen, Ausflugszielen, Anreise-/Ausflugstipps, Zwei-Klick-Wetter und Zwei-Klick-Karte
- `ausfluege.html` – Filterbare Spazier-, Wander- und Radtouren rund um Terfens inkl. Gehzeiten, ÖPNV-Tipps und Zwei-Klick-Wetter-Widget (Open-Meteo)
- `geschichte.html` – Chronik von Terfens mit Epochen-Schnellnavigation und Scroll-Spy
- `galerie.html` – Filterbare Fotogalerie mit Split-Feature-Karte, URL-Hash-Filtern und tastatur-/touchbedienbarer Lightbox
- `impressum.html` – Angaben gemäß § 5 ECG und § 25 MedienG
- `datenschutz.html` – DSGVO- & TKG-2021-konforme Datenschutzerklärung inkl. 1-Klick-Opt-out
- `404.html` – Benutzerdefinierte Fehlerseite für GitHub Pages
- `admin.html` – Passwortgeschützte Besucher-Übersicht (Supabase RPC, KPI-Karten, Filter, CSV-Export)

## Lokale Entwicklung & Prüfung

Da die Seite ohne Build-Schritt aus reinem HTML, CSS und JavaScript besteht, genügt ein lokaler HTTP-Server im Repository-Wurzelverzeichnis:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Die automatische Struktur-, Asset-, Manifest- und Logikprüfung lässt sich lokal mit Node.js 22 ausführen:

```bash
node .github/scripts/check.mjs
```

## Bilder & Lizenzen

Alle Fotografien stammen von [Wikimedia Commons](https://commons.wikimedia.org) und stehen unter freien Creative-Commons-Lizenzen bzw. sind gemeinfrei (Public Domain). Sie werden optimiert als lokale WebP-Dateien (`640w` / `1280w` / `1600w`) unter `assets/img/` ausgeliefert; Urheber, konkrete Lizenz und Link zur Originaldatei stehen direkt unter jedem Bild sowie in der Lightbox.

## Datenschutz, PWA & Sicherheitshinweise

- **Zwei-Klick-Schutz:** OpenStreetMap (`index.html`) und Open-Meteo (`index.html`, `ausfluege.html`) werden erst nach aktivem Nutzerklick geladen.
- **Datensparsame Statistik:** IP-Adressen werden vor Speicherung anonymisiert (`ANONYMIZE_IP: true`, IPv4 `/24` bzw. IPv6 `/48`); auf `localhost`/`127.0.0.1` sowie auf `impressum.html`, `datenschutz.html` und `404.html` ist das Tracking deaktiviert. GPS-Abfragen erfolgen ausschließlich freiwillig per Button-Klick.
- **Offline-Unterstützung (PWA):** `manifest.webmanifest` und `sw.js` cachen ausschließlich statische öffentliche Seiten und lokale Bilder; `admin.html` sowie externe APIs bleiben unberührt.
- **Hinweis zu `admin.html`:** Die Besucher-Abfrage nutzt aktuell Supabase-RPC-Funktionen mit Passwort-Parameter. Mittelfristig empfiehlt sich eine Umstellung auf **Supabase Auth** (E-Mail/Passwort mit JWT und Row-Level-Security-Policies).