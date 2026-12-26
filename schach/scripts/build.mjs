import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'server/public');
const chessModule = resolve(root, 'node_modules/chess.js/dist/esm/chess.js');
const stockfishPackage = resolve(root, 'node_modules/stockfish');

const pathExists = async (path) => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

// Pure-Node PNG generator (RGBA) for crisp PWA icons without native deps
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
};

const encodePng = (width, height, rgba) => {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
};

const generateAppIconPng = (size) => {
  const rgba = Buffer.alloc(size * size * 4);
  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  };

  // Normalized polygon/shape test for crisp Chess.com-style knight/pawn emblem
  const isInsideRoundRect = (u, v, x0, y0, x1, y1, rad) => {
    const cx = Math.max(x0 + rad, Math.min(x1 - rad, u));
    const cy = Math.max(y0 + rad, Math.min(y1 - rad, v));
    return (u - cx) ** 2 + (v - cy) ** 2 <= rad ** 2;
  };

  // Subtle green chess pawn/crown emblem centered on #262421 dark canvas with subtle 2x2 checkered accents
  for (let y = 0; y < size; y += 1) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x += 1) {
      const u = (x + 0.5) / size;
      // Background #262421 with subtle #302e2b border checker vignette
      const tile = (Math.floor(u * 4) + Math.floor(v * 4)) % 2 === 0;
      let r = tile ? 38 : 44;
      let g = tile ? 36 : 42;
      let b = tile ? 33 : 38;

      // Subtle inner frame accent
      if (isInsideRoundRect(u, v, 0.08, 0.08, 0.92, 0.92, 0.16) && !isInsideRoundRect(u, v, 0.095, 0.095, 0.905, 0.905, 0.145)) {
        r = 129; g = 182; b = 76;
      }

      // 3D shadow for pawn emblem (#45753c)
      const inPawn = (px, py) => {
        const head = (px - 0.5) ** 2 + (py - 0.30) ** 2 <= 0.135 ** 2;
        const collar = isInsideRoundRect(px, py, 0.34, 0.42, 0.66, 0.485, 0.032);
        const body = py >= 0.47 && py <= 0.72 && Math.abs(px - 0.5) <= (0.09 + (py - 0.47) * 0.52);
        const base = isInsideRoundRect(px, py, 0.23, 0.71, 0.77, 0.815, 0.045);
        return head || collar || body || base;
      };

      if (inPawn(u, v - 0.025)) {
        r = 69; g = 117; b = 60;
      }
      if (inPawn(u, v)) {
        r = 129; g = 182; b = 76;
        // Soft top-left highlight
        if (u < 0.48 && (u - 0.45) ** 2 + (v - 0.26) ** 2 <= 0.055 ** 2) {
          r = 166; g = 216; b = 114;
        }
      }

      setPx(x, y, r, g, b, 255);
    }
  }

  return encodePng(size, size, rgba);
};

const findFiles = async (directory) => {
  const found = [];
  const visit = async (path) => {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const child = resolve(path, entry.name);
      if (entry.isDirectory()) await visit(child);
      else found.push({ name: entry.name, path: child });
    }
  };
  await visit(directory);
  return found;
};

const findEngineAssets = async () => {
  if (!await pathExists(stockfishPackage)) {
    throw new Error('Stockfish package is missing. Run `npm install` in /schach before running `npm run build`.');
  }

  const assetDirectories = [resolve(stockfishPackage, 'src'), resolve(stockfishPackage, 'bin')];
  let files = [];
  for (const directory of assetDirectories) {
    if (await pathExists(directory)) {
      files = await findFiles(directory);
      if (files.length > 0) break;
    }
  }
  if (files.length === 0) {
    throw new Error('No Stockfish assets found under node_modules/stockfish/src or bin. Reinstall Stockfish and retry the build.');
  }

  const javascript = files.filter(({ name }) => name.endsWith('.js'));
  const preferredWorker = javascript.find(({ name }) => /-lite-single[^/]*\.js$/i.test(name));
  const worker = preferredWorker || javascript.find(({ name }) => /-single[^/]*\.js$/i.test(name));
  if (!worker) {
    throw new Error('No single-threaded Stockfish worker was found in node_modules/stockfish/src or bin.');
  }

  const wasmFiles = files.filter(({ name }) => name.endsWith('.wasm'));
  const workerStem = worker.name.slice(0, -3);
  const matchingWasm = wasmFiles.filter(({ name }) => name === `${workerStem}.wasm`);
  const selectedWasm = matchingWasm.length > 0
    ? matchingWasm
    : wasmFiles.filter(({ name }) => worker.name.toLowerCase().includes('lite-single')
      ? name.toLowerCase().includes('lite-single')
      : name.toLowerCase().includes('single'));
  if (selectedWasm.length === 0) {
    throw new Error(`No matching Stockfish WASM file was found for ${worker.name}.`);
  }

  return { worker, wasmFiles: selectedWasm };
};

const engineAssets = await findEngineAssets();
if (!await pathExists(chessModule)) {
  throw new Error('chess.js is missing. Run `npm install` in /schach before running `npm run build`.');
}

await rm(output, { recursive: true, force: true });
await mkdir(resolve(output, 'vendor'), { recursive: true });
await mkdir(resolve(output, 'engine'), { recursive: true });
await mkdir(resolve(output, 'icons'), { recursive: true });
await cp(resolve(root, 'client'), output, { recursive: true });
await cp(chessModule, resolve(output, 'vendor/chess.js'));

// Generate crisp PWA app icons
await writeFile(resolve(output, 'icons/icon-192.png'), generateAppIconPng(192));
await writeFile(resolve(output, 'icons/icon-512.png'), generateAppIconPng(512));

const clientDir = resolve(root, 'client');
const clientFiles = (await readdir(clientDir, { withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name)
  .sort();
const hasher = createHash('sha256');
for (const name of clientFiles) {
  hasher.update(name);
  hasher.update(await readFile(resolve(clientDir, name)));
}
hasher.update(engineAssets.worker.name);
hasher.update(await readFile(chessModule));
const buildHash = hasher.digest('hex').slice(0, 8);

const indexPath = resolve(output, 'index.html');
const indexHtml = (await readFile(indexPath, 'utf8'))
  .replace('href="/styles.css"', `href="/styles.css?v=${buildHash}"`)
  .replace('src="/app.js"', `src="/app.js?v=${buildHash}"`);
await writeFile(indexPath, indexHtml, 'utf8');

const precacheUrls = new Set([
  '/',
  `/styles.css?v=${buildHash}`,
  `/app.js?v=${buildHash}`,
  '/manifest.webmanifest',
  '/vendor/chess.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/engine/manifest.json',
  `/engine/${engineAssets.worker.name}`
]);

for (const name of clientFiles) {
  if (!name.endsWith('.js') || name === 'sw.js') continue;
  const jsPath = resolve(output, name);
  const src = await readFile(jsPath, 'utf8');
  const rewritten = src.replace(/from '\.\/([a-z0-9-]+)\.js'/g, `from './$1.js?v=${buildHash}'`);
  if (rewritten !== src) {
    await writeFile(jsPath, rewritten, 'utf8');
  }
  precacheUrls.add(`/${name}?v=${buildHash}`);
}

for (const asset of [engineAssets.worker, ...engineAssets.wasmFiles]) {
  await cp(asset.path, resolve(output, 'engine', asset.name));
  precacheUrls.add(`/engine/${asset.name}`);
}

const expectedWasmName = 'stockfish.wasm';
if (!engineAssets.wasmFiles.some(({ name }) => name === expectedWasmName)) {
  await cp(engineAssets.wasmFiles[0].path, resolve(output, 'engine', expectedWasmName));
}

await writeFile(
  resolve(output, 'engine/manifest.json'),
  `${JSON.stringify({ workerUrl: `/engine/${engineAssets.worker.name}` }, null, 2)}\n`
);

const swPath = resolve(output, 'sw.js');
if (await pathExists(swPath)) {
  const swSrc = (await readFile(swPath, 'utf8'))
    .replace('__BUILD_HASH__', buildHash)
    .replace('__PRECACHE_URLS__', JSON.stringify([...precacheUrls], null, 2));
  await writeFile(swPath, swSrc, 'utf8');
}

console.log(`Built client assets (v=${buildHash}), PWA icons, SW, and ${engineAssets.worker.name} into server/public`);
