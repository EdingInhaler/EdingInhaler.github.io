import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AnalysisCancelledError,
  StockfishWorkerController,
  detectDeviceProfile,
  parseUciInfo,
  parseUciScore
} from '../client/stockfish-uci.js';

class FakeWorker {
  constructor(url) {
    this.url = url;
    this.commands = [];
    this.terminated = false;
  }

  postMessage(command) {
    this.commands.push(command);
    queueMicrotask(() => {
      if (command === 'uci') this.onmessage({ data: 'uciok' });
      if (command === 'isready') this.onmessage({ data: 'readyok' });
      if (command.startsWith('go ')) {
        this.onmessage({ data: 'info depth 10 multipv 1 score cp 45 pv e2e4 e7e5 g1f3' });
        this.onmessage({ data: 'info depth 10 multipv 2 score cp -15 pv d2d4 d7d5' });
        this.onmessage({ data: 'bestmove e2e4 ponder e7e5' });
      }
    });
  }

  terminate() {
    this.terminated = true;
  }
}

test('parses centipawn, mate, multipv, and full PV lines from UCI info', () => {
  assert.deepEqual(parseUciScore('info depth 16 score cp -32 nodes 900'), { cp: -32, mate: null });
  assert.deepEqual(parseUciScore('info depth 20 score mate 3 pv e2e4'), { cp: 29997, mate: 3 });
  assert.deepEqual(parseUciScore('info depth 9 score mate -2'), { cp: -29998, mate: -2 });
  assert.equal(parseUciScore('info depth 3 nodes 99'), null);

  assert.deepEqual(parseUciInfo('info depth 12 multipv 2 score cp 28 nodes 1200 pv e2e4 e7e5 g1f3'), {
    score: { cp: 28, mate: null },
    depth: 12,
    multipv: 2,
    pv: ['e2e4', 'e7e5', 'g1f3'],
    pvMove: 'e2e4'
  });
});

test('detects mobile vs desktop Hash MB and default depth preset', () => {
  const mobile = detectDeviceProfile({ userAgent: 'iPhone', deviceMemory: 4, screenWidth: 390 });
  assert.equal(mobile.isMobile, true);
  assert.equal(mobile.hashMb, 16);
  assert.equal(mobile.defaultPreset, 'mobile');

  const desktop = detectDeviceProfile({ userAgent: 'Mozilla/5.0 X11 Linux', deviceMemory: 16, screenWidth: 1440 });
  assert.equal(desktop.isMobile, false);
  assert.equal(desktop.hashMb, 64);
  assert.equal(desktop.defaultPreset, 'balanced');
});

test('initializes Stockfish with Hash and MultiPV=2 and returns sorted PV lines', async () => {
  let worker;
  const controller = new StockfishWorkerController({
    fetcher: async (url) => {
      assert.equal(url, '/engine/manifest.json');
      return { ok: true, json: async () => ({ workerUrl: '/engine/stockfish-19-lite-single.js' }) };
    },
    workerFactory: (url) => {
      worker = new FakeWorker(url);
      return worker;
    }
  });

  await controller.initialize({ hashMb: 32, multiPv: 2 });
  const result = await controller.search('fen-position', { depth: 10 });
  assert.equal(result.bestMove, 'e2e4');
  assert.deepEqual(result.score, { cp: 45, mate: null });
  assert.equal(result.lines.length, 2);
  assert.equal(result.lines[0].multipv, 1);
  assert.equal(result.lines[1].multipv, 2);
  assert.equal(result.lines[1].move, 'd2d4');
  assert.ok(worker.commands.includes('setoption name Hash value 32'));
  assert.ok(worker.commands.includes('setoption name MultiPV value 2'));
  assert.ok(worker.commands.includes('go depth 10'));

  controller.terminate();
  assert.equal(worker.terminated, true);
});

test('cancel terminates the worker and rejects an active search cleanly', async () => {
  let worker;
  const controller = new StockfishWorkerController({
    fetcher: async () => ({ ok: true, json: async () => ({ workerUrl: '/engine/stockfish-19-lite-single.js' }) }),
    workerFactory: (url) => {
      worker = new FakeWorker(url);
      worker.postMessage = (command) => {
        worker.commands.push(command);
        queueMicrotask(() => {
          if (command === 'uci') worker.onmessage({ data: 'uciok' });
          if (command === 'isready') worker.onmessage({ data: 'readyok' });
        });
      };
      return worker;
    }
  });
  await controller.initialize();
  const pending = controller.search('fen-position', { depth: 12 });
  controller.cancel();
  await assert.rejects(pending, AnalysisCancelledError);
  assert.equal(worker.terminated, true);
});
