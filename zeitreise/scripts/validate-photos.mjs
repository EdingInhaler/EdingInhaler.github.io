import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePhotosCatalog } from "../engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const catalogPath = path.join(repoRoot, "zeitreise/data/photos.json");

if (!fs.existsSync(catalogPath)) {
  console.error(`FAIL: Katalog nicht gefunden: ${catalogPath}`);
  process.exit(1);
}

let catalog;
try {
  catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
} catch (err) {
  console.error(`FAIL: Ungültiges JSON in photos.json: ${err.message}`);
  process.exit(1);
}

const existsFn = (relPath) => {
  const clean = relPath.split("#")[0].split("?")[0].replace(/^\//, "");
  return fs.existsSync(path.join(repoRoot, clean));
};

const result = validatePhotosCatalog(catalog, existsFn);
if (!result.ok) {
  console.error("FAIL: zeitreise/data/photos.json enthält Fehler:");
  for (const err of result.errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

const withToday = catalog.filter((p) => Boolean(p.todayImage)).length;
console.log(`OK: zeitreise/data/photos.json valid (${catalog.length} Fotos, ${withToday} mit Damals-vs.-Heute-Vergleich)`);
