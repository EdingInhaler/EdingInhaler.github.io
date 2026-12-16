import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalysisQueue, QueueFullError } from '../server/analysis/job-queue.js';

test('limits concurrent analysis and rejects excess queued jobs', async () => {
  const queue = new AnalysisQueue({ concurrency: 1, maxQueue: 1 });
  let releaseFirst;
  const first = queue.enqueue(() => new Promise((resolve) => { releaseFirst = resolve; }));
  await new Promise((resolve) => setImmediate(resolve));
  const second = queue.enqueue(async () => 'second');
  assert.throws(() => queue.enqueue(async () => 'overflow'), QueueFullError);
  releaseFirst('first');
  assert.equal(await first, 'first');
  assert.equal(await second, 'second');
  assert.equal(queue.active, 0);
});
