import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePhotosCatalog } from "../engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const catalogPath = path.join(repoRoot, "zeitreise/data/photos.json");
const boundaryPath = path.join(repoRoot, "assets/data/terfens-boundary.json");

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

function pointInBoundary(lat, lng, boundary) {
  let inside = false;
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
    const yi = Number(boundary[i][0]);
    const xi = Number(boundary[i][1]);
    const yj = Number(boundary[j][0]);
    const xj = Number(boundary[j][1]);
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

if (!fs.existsSync(boundaryPath)) {
  console.error(`FAIL: Gemeindegrenz-Polygon nicht gefunden: ${boundaryPath}`);
  process.exit(1);
}

const boundary = JSON.parse(fs.readFileSync(boundaryPath, "utf8"));
const outsideErrors = [];
for (const photo of catalog) {
  const [lat, lng] = Array.isArray(photo.coords) ? photo.coords : [NaN, NaN];
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !pointInBoundary(lat, lng, boundary)) {
    outsideErrors.push(`${photo.id} (${photo.title}): [${lat}, ${lng}] liegt außerhalb von Terfens`);
  }
}
if (outsideErrors.length > 0) {
  console.error("FAIL: zeitreise/data/photos.json enthält Fotos außerhalb der Gemeindegrenze Terfens:");
  for (const err of outsideErrors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

const withToday = catalog.filter((p) => Boolean(p.todayImage)).length;
console.log(`OK: zeitreise/data/photos.json valid (${catalog.length} Fotos, ${withToday} mit Damals-vs.-Heute-Vergleich, alle in Terfens)`);
