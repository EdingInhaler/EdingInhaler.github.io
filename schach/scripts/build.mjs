import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
await cp(resolve(root, 'client'), output, { recursive: true });
await cp(chessModule, resolve(output, 'vendor/chess.js'));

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
const buildHash = hasher.digest('hex').slice(0, 8);

const indexPath = resolve(output, 'index.html');
const indexHtml = (await readFile(indexPath, 'utf8'))
  .replace('href="/styles.css"', `href="/styles.css?v=${buildHash}"`)
  .replace('src="/app.js"', `src="/app.js?v=${buildHash}"`);
await writeFile(indexPath, indexHtml, 'utf8');

for (const name of clientFiles) {
  if (!name.endsWith('.js')) continue;
  const jsPath = resolve(output, name);
  const src = await readFile(jsPath, 'utf8');
  const rewritten = src.replace(/from '\.\/([a-z0-9-]+)\.js'/g, `from './$1.js?v=${buildHash}'`);
  if (rewritten !== src) {
    await writeFile(jsPath, rewritten, 'utf8');
  }
}

for (const asset of [engineAssets.worker, ...engineAssets.wasmFiles]) {
  await cp(asset.path, resolve(output, 'engine', asset.name));
}

const expectedWasmName = 'stockfish.wasm';
if (!engineAssets.wasmFiles.some(({ name }) => name === expectedWasmName)) {
  await cp(engineAssets.wasmFiles[0].path, resolve(output, 'engine', expectedWasmName));
}

await writeFile(
  resolve(output, 'engine/manifest.json'),
  `${JSON.stringify({ workerUrl: `/engine/${engineAssets.worker.name}` }, null, 2)}\n`
);

console.log(`Built client assets (v=${buildHash}) and ${engineAssets.worker.name} into server/public`);
