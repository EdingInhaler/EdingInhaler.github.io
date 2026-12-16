import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'server/public');
const chessModule = resolve(root, 'node_modules/chess.js/dist/esm/chess.js');

await rm(output, { recursive: true, force: true });
await mkdir(resolve(output, 'vendor'), { recursive: true });
await cp(resolve(root, 'client'), output, { recursive: true });
await cp(chessModule, resolve(output, 'vendor/chess.js'));
console.log('Built client assets into server/public');
