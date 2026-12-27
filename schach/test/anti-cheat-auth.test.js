import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPlayerTelemetry,
  evaluateFairPlay,
  recordMoveTiming,
  recordTelemetryEvent
} from '../server/anti-cheat.js';
import { SchachDatabase } from '../server/db.js';

process.env.SCHACH_NO_LISTEN = '1';
const { createServerApp } = await import('../server/main.js');

test('anti-cheat flags frequent tab-switching combined with robotic move cadence', () => {
  const tel = createPlayerTelemetry();
  let t = 100000;
  for (let i = 0; i < 16; i += 1) {
    if (i >= 4) {
      // Paired blur + visibility_hidden should count once
      recordTelemetryEvent(tel, 'blur', t);
      recordTelemetryEvent(tel, 'visibility_hidden', t + 50);
      recordTelemetryEvent(tel, 'focus', t + 1800);
    }
    t += 5000;
    recordMoveTiming(tel, 5000 + (i % 2) * 80, t, { isPremove: false });
  }
  const res = evaluateFairPlay(tel, { category: 'blitz' });
  assert.equal(res.flagged, true);
  assert.ok(res.reasons.includes('frequent_tab_switching'));
  assert.ok(res.reasons.includes('robotic_move_cadence'));
  assert.ok(res.suspicionScore >= 65);
});

test('anti-cheat does not flag normal human play with varied move times', () => {
  const tel = createPlayerTelemetry();
  const times = [1200, 2400, 3100, 900, 5600, 14200, 2200, 8800, 3100, 19500, 4100, 1400, 11300, 6200, 2900, 9100];
  let t = 100000;
  for (const ms of times) {
    t += ms;
    recordMoveTiming(tel, ms, t, { isPremove: false });
  }
  const res = evaluateFairPlay(tel, { category: 'blitz' });
  assert.equal(res.flagged, false);
  assert.equal(res.suspicionScore, 0);
  assert.deepEqual(res.reasons, []);
});

test('db persists fair-play flags and auto-restricts account after 3 flags', () => {
  const db = new SchachDatabase(':memory:');
  try {
    const user = db.registerUser('FairPlayer', 'secret123');
    assert.equal(user.fairplayWarnings, 0);
    assert.equal(user.fairplayRestricted, false);

    const r1 = db.recordFairPlayFlag({ gameId: 'G1', userId: user.id, score: 70, reasons: ['frequent_tab_switching'], stats: {} });
    assert.equal(r1.warnings, 1);
    assert.equal(r1.restricted, false);

    const r2 = db.recordFairPlayFlag({ gameId: 'G2', userId: user.id, score: 72, reasons: ['robotic_move_cadence'], stats: {} });
    assert.equal(r2.warnings, 2);
    assert.equal(r2.restricted, false);

    const r3 = db.recordFairPlayFlag({ gameId: 'G3', userId: user.id, score: 68, reasons: ['frequent_tab_switching'], stats: {} });
    assert.equal(r3.warnings, 3);
    assert.equal(r3.restricted, true);

    const status = db.getFairPlayStatusForUser(user.id);
    assert.equal(status.warnings, 3);
    assert.equal(status.restricted, true);
    assert.equal(status.recentFlags.length, 3);
  } finally {
    db.close();
  }
});

test('server enforces mandatory auth on puzzle-rush, fairplay routes, and prevents duplicate reports', async () => {
  const server = createServerApp({ dbPath: ':memory:', maxRooms: 2 });
  await new Promise((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Unauthenticated requests must be rejected with 401
    const rushAnon = await fetch(`${base}/api/puzzle-rush/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: '3min', score: 12 })
    });
    assert.equal(rushAnon.status, 401);

    const fpStatusAnon = await fetch(`${base}/api/fairplay/status`);
    assert.equal(fpStatusAnon.status, 401);

    const fpReportAnon = await fetch(`${base}/api/fairplay/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: 'ABC123', reason: 'engine' })
    });
    assert.equal(fpReportAnon.status, 401);

    // Unauthenticated Socket.IO handshake must be rejected
    const wsRes = await fetch(`${base}/socket.io/?EIO=4&transport=polling`);
    const wsText = await wsRes.text();
    assert.equal(wsRes.status, 200);
    assert.ok(wsText.startsWith('0'), 'expected Engine.IO open packet');
    const sid = JSON.parse(wsText.slice(1)).sid;
    await fetch(`${base}/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: '40'
    });
    const nextPoll = await (await fetch(`${base}/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`)).text();
    assert.ok(nextPoll.includes('AUTH_REQUIRED'), `expected AUTH_REQUIRED in Socket.IO response, got: ${nextPoll}`);

    // Register & verify authenticated access + duplicate report prevention
    const regRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Reporter1', password: 'password123' })
    });
    assert.equal(regRes.status, 201);
    const cookieHeader = regRes.headers.get('set-cookie').split(';')[0];

    const rushAuth = await fetch(`${base}/api/puzzle-rush/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ mode: '3min', score: 15 })
    });
    assert.equal(rushAuth.status, 201);

    const fpStatusAuth = await fetch(`${base}/api/fairplay/status`, { headers: { Cookie: cookieHeader } });
    assert.equal(fpStatusAuth.status, 200);
    const fpStatus = await fpStatusAuth.json();
    assert.equal(fpStatus.warnings, 0);
    assert.equal(fpStatus.restricted, false);

    const rep1 = await fetch(`${base}/api/fairplay/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ gameId: 'GAME999', reason: 'engine', details: 'Sehr konstante Zugzeiten' })
    });
    assert.equal(rep1.status, 201);

    const rep2 = await fetch(`${base}/api/fairplay/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ gameId: 'GAME999', reason: 'engine' })
    });
    assert.equal(rep2.status, 409);
  } finally {
    await new Promise((resolve) => server.io.close(() => server.httpServer.close(resolve)));
    server.dispose();
  }
});
