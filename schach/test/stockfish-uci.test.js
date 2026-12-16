import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalysisCancelledError, StockfishWorkerController } from '../client/stockfish-uci.js';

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
        this.onmessage({ data: 'info depth 8 score cp -22 pv e2e4 e7e5' });
        this.onmessage({ data: 'bestmove e2e4 ponder e7e5' });
      }
    });
  }

  terminate() {
    this.terminated = true;
  }
}

test('initializes a same-origin manifest worker and sends UCI search commands', async () => {
  let worker;
  const controller = new StockfishWorkerController({
    fetcher: async (url) => {
      assert.equal(url, '/engine/manifest.json');
      return { ok: true, json: async () => ({ workerUrl: '/engine/stockfish-lite-single.js' }) };
    },
    workerFactory: (url) => {
      worker = new FakeWorker(url);
      return worker;
    }
  });

  await controller.initialize();
  const result = await controller.search('fen-position', { depth: 8 });
  assert.deepEqual(result, { bestMove: 'e2e4', score: { cp: -22, mate: null } });
  assert.equal(worker.url, '/engine/stockfish-lite-single.js');
  assert.ok(worker.commands.includes('ucinewgame'));
  assert.ok(worker.commands.includes('position fen fen-position'));
  assert.ok(worker.commands.includes('go depth 8'));
  controller.terminate();
  assert.equal(worker.terminated, true);
});

test('cancel terminates the worker and rejects an active search cleanly', async () => {
  let worker;
  const controller = new StockfishWorkerController({
    fetcher: async () => ({ ok: true, json: async () => ({ workerUrl: '/engine/stockfish-lite-single.js' }) }),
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
