import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

test('client socket events are registered and handled by the server', async () => {
  const [client, gameServer, mainServer] = await Promise.all([
    readFile(resolve(root, 'client/app.js'), 'utf8'),
    readFile(resolve(root, 'server/game-manager.js'), 'utf8'),
    readFile(resolve(root, 'server/main.js'), 'utf8')
  ]);
  const events = (source, expression) => [...source.matchAll(expression)].map((match) => match[1]);
  const clientOutgoing = new Set(events(client, /socket\.emit\('([^']+)'/g));
  const clientIncoming = new Set(events(client, /socket\.on\('([^']+)'/g));
  const registered = new Set([...events(gameServer, /socket\.on\('([^']+)'/g), ...events(mainServer, /socket\.on\('([^']+)'/g)]);
  const emitted = new Set([...events(gameServer, /\.emit\('([^']+)'/g), ...events(mainServer, /\.emit\('([^']+)'/g)]);
  const socketBuiltins = new Set(['connect', 'disconnect', 'connect_error']);

  assert.deepEqual([...clientOutgoing].filter((event) => !registered.has(event)), []);
  assert.deepEqual([...clientIncoming].filter((event) => !emitted.has(event) && !socketBuiltins.has(event)), []);
  assert.match(mainServer, /app\.set\('trust proxy', 1\)/);
  assert.match(mainServer, /pingInterval:\s*20000/);
  assert.match(mainServer, /pingTimeout:\s*20000/);
  assert.match(client, /window\.io\(\{\s*autoConnect:\s*false\s*\}\)/);
  assert.doesNotMatch(mainServer, /analysis:(?:start|progress|complete|error)|RECKLESS_PATH|child_process/);
  assert.match(client, /new StockfishWorkerController/);
});
