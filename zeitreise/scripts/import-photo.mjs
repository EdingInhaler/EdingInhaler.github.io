import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validatePhotosCatalog } from "../engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const assetsDir = path.join(repoRoot, "zeitreise/assets");
const catalogPath = path.join(repoRoot, "zeitreise/data/photos.json");

function parseArgs(argv) {
  const opts = { input: null, today: null, yearRange: null, coords: null, hint: "", sourceUrl: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--") && !opts.input) {
      opts.input = arg;
    } else if (arg === "--id") {
      opts.id = argv[++i];
    } else if (arg === "--year") {
      opts.year = Number(argv[++i]);
    } else if (arg === "--year-range") {
      const parts = String(argv[++i] || "").split(/[-,]/).map(Number);
      if (parts.length === 2) opts.yearRange = parts;
    } else if (arg === "--title") {
      opts.title = argv[++i];
    } else if (arg === "--location") {
      opts.location = argv[++i];
    } else if (arg === "--coords") {
      const parts = String(argv[++i] || "").split(",").map(Number);
      if (parts.length === 2) opts.coords = parts;
    } else if (arg === "--hint") {
      opts.hint = argv[++i] || "";
    } else if (arg === "--story") {
      opts.story = argv[++i];
    } else if (arg === "--credit") {
      opts.credit = argv[++i];
    } else if (arg === "--source-url") {
      opts.sourceUrl = argv[++i] || null;
    } else if (arg === "--today") {
      opts.today = argv[++i];
    }
  }
  return opts;
}

function commandExists(cmd) {
  try {
    execFileSync("which", [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function convertAndStripExif(inputFile, outputFile, maxWidth = 1280) {
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  if (commandExists("cwebp")) {
    execFileSync("cwebp", ["-quiet", "-q", "82", "-metadata", "none", "-resize", String(maxWidth), "0", inputFile, "-o", outputFile], {
      stdio: "inherit"
    });
    return "cwebp";
  }
  if (commandExists("ffmpeg")) {
    execFileSync(
      "ffmpeg",
      ["-y", "-loglevel", "error", "-i", inputFile, "-map_metadata", "-1", "-vf", `scale='min(${maxWidth},iw)':-2`, "-quality", "82", outputFile],
      { stdio: "inherit" }
    );
    return "ffmpeg";
  }
  if (commandExists("python3")) {
    execFileSync(
      "python3",
      [
        "-c",
        `
from PIL import Image, ImageOps
import sys
src, dst, max_w = sys.argv[1], sys.argv[2], int(sys.argv[3])
im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
if im.width > max_w:
    h = round(im.height * (max_w / im.width))
    im = im.resize((max_w, h), Image.Resampling.LANCZOS)
im.save(dst, "WEBP", quality=82, method=6)
`,
        inputFile,
        outputFile,
        String(maxWidth)
      ],
      { stdio: "inherit" }
    );
    return "python3-pillow";
  }
  throw new Error("Kein Bildkonverter gefunden. Bitte cwebp, ffmpeg oder python3-pil installieren.");
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.input || !opts.id || !opts.year || !opts.title || !opts.location || !opts.story || !opts.credit) {
    console.error(
      "Nutzung: node zeitreise/scripts/import-photo.mjs <bild> --id <id> --year <jahr> --title \"...\" --location \"...\" --story \"...\" --credit \"...\" [--year-range 1965-1968] [--coords 47.322,11.642] [--hint \"...\"] [--today <vergleichsbild>]"
    );
    process.exit(1);
  }

  const inputPath = path.resolve(opts.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`FAIL: Eingabedatei nicht gefunden: ${inputPath}`);
    process.exit(1);
  }

  const outRel = `zeitreise/assets/${opts.id}.webp`;
  const outAbs = path.join(assetsDir, `${opts.id}.webp`);
  const tool = convertAndStripExif(inputPath, outAbs, 1280);

  let todayRel = null;
  if (opts.today) {
    const todayInput = path.resolve(opts.today);
    if (!fs.existsSync(todayInput)) {
      console.error(`FAIL: Vergleichsbild (--today) nicht gefunden: ${todayInput}`);
      process.exit(1);
    }
    todayRel = `zeitreise/assets/${opts.id}-heute.webp`;
    convertAndStripExif(todayInput, path.join(assetsDir, `${opts.id}-heute.webp`), 1280);
  }

  const entry = {
    id: opts.id,
    title: opts.title,
    year: opts.year,
    yearRange: opts.yearRange || null,
    location: opts.location,
    coords: opts.coords || null,
    hint: opts.hint || "",
    story: opts.story,
    credit: opts.credit,
    sourceUrl: opts.sourceUrl || null,
    image: outRel,
    todayImage: todayRel
  };

  const existing = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  const existsFn = (rel) => fs.existsSync(path.join(repoRoot, rel));
  const check = validatePhotosCatalog([...existing, entry], existsFn);
  if (!check.ok) {
    console.error("FAIL: Eintrag ist nicht schema-konform:");
    for (const err of check.errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(`OK: Foto konvertiert & EXIF/GPS entfernt via ${tool} -> ${outRel}`);
  if (todayRel) console.log(`OK: Vergleichsfoto konvertiert & EXIF/GPS entfernt -> ${todayRel}`);
  console.log("\nJSON-Eintrag für zeitreise/data/photos.json:\n");
  console.log(JSON.stringify(entry, null, 2));
}

main();
