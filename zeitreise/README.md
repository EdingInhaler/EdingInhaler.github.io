# Terfens Zeitreise – Foto-Katalog erweitern

`zeitreise/data/photos.json` enthält aktuell ein lizenzfreies Starter-Set aus den bereits auf `terfens.me` vorhandenen Wikimedia-Commons-Bildern (inklusive der historischen Aufnahme von **1963** aus der Sammlung Risch-Lau).

## Eigene historische Fotos hinzufügen

1. **Bild ablegen:** Speichere dein altes Foto als `.webp` (empfohlen, max. `1280px` breit, ~150–250 KB) oder `.jpg` im Ordner `zeitreise/assets/`.
2. **Eintrag ergänzen:** Füge in `zeitreise/data/photos.json` ein neues Objekt hinzu:

```json
{
  "id": "dorfplatz-1968",
  "title": "Dorfplatz Terfens",
  "year": 1968,
  "yearRange": [1966, 1970],
  "location": "Terfens Dorf",
  "coords": [47.3222, 11.6423],
  "hint": "Schau auf die Autos und die alte Straßenführung.",
  "story": "Kurzer historischer Kontext zum Bild.",
  "credit": "Privatarchiv / Quelle (Genehmigt)",
  "sourceUrl": null,
  "image": "zeitreise/assets/dorfplatz-1968.webp",
  "todayImage": "zeitreise/assets/dorfplatz-heute.webp"
}
```

### Felder erklärt
- `id`: Eindeutige Kennung (nur Kleinbuchstaben, Zahlen und Bindestriche).
- `year`: Hauptjahr (`1850`–`2030`).
- `yearRange`: Optional `[von, bis]` bei ungefährer Datierung. Jeder Tipp in dieser Spanne gibt **5.000 Punkte**. Sonst `null`.
- `coords`: `[Breitengrad, Längengrad]` in Tirol für den optionalen Pro-Modus („+ Aufnahmeort auf Karte raten“).
- `image`: Relativer Pfad vom Repo-Root aus.
- `todayImage`: Optionales heutiges Vergleichsfoto vom selben Blickwinkel. Wenn gesetzt, zeigt die Auflösung automatisch den interaktiven **Damals-vs.-Heute-Slider**.
- `sourceUrl`: Optionaler Link zur Quelle/Lizenz (oder `null`).

## Automatisch prüfen

```bash
node zeitreise/scripts/validate-photos.mjs
node --test zeitreise/zeitreise.test.mjs
```

Achte darauf, nur **eigene Fotos**, **gemeinfreie/CC-lizenzierte Bilder** oder ausdrücklich **genehmigte Archivaufnahmen** einzubinden.
