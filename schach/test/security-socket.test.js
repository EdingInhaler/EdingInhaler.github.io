import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSessionCookie,
  createRateLimiter,
  isAllowedHttpMutation,
  isAllowedOrigin,
  parseCookies,
  sanitizeText
} from '../server/security.js';

process.env.SCHACH_NO_LISTEN = '1';
const { createServerApp } = await import('../server/main.js');

test('origin allowlist accepts schach.terfens.me and localhost, rejects untrusted hosts', () => {
  assert.equal(isAllowedOrigin('https://schach.terfens.me'), true);
  assert.equal(isAllowedOrigin('http://localhost:3050'), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:3050'), true);
  assert.equal(isAllowedOrigin(undefined), true);
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);

  assert.equal(isAllowedHttpMutation({ method: 'GET', headers: { origin: 'https://evil.example.com' } }), true);
  assert.equal(isAllowedHttpMutation({ method: 'POST', headers: { origin: 'https://schach.terfens.me' } }), true);
  assert.equal(isAllowedHttpMutation({ method: 'POST', headers: { origin: 'https://evil.example.com' } }), false);
  assert.equal(isAllowedHttpMutation({ method: 'POST', headers: { 'sec-fetch-site': 'cross-site' } }), false);
});

test('sanitizes XSS payloads and parses/builds HttpOnly SameSite=Lax cookies', () => {
  assert.equal(sanitizeText('  <b>Max\u0000</b>  ', 16), 'bMax/b');
  const cookie = buildSessionCookie('tok_12345', { secure: true });
  assert.ok(cookie.includes('HttpOnly'));
  assert.ok(cookie.includes('SameSite=Lax'));
  assert.ok(cookie.includes('Secure'));
  assert.equal(parseCookies('foo=1; schach_sid=tok_12345').schach_sid, 'tok_12345');
});

test('rate limiter blocks requests over threshold within window', () => {
  const rl = createRateLimiter({ windowMs: 10000, max: 3 });
  assert.equal(rl.check('ip1').allowed, true);
  assert.equal(rl.check('ip1').allowed, true);
  assert.equal(rl.check('ip1').allowed, true);
  assert.equal(rl.check('ip1').allowed, false);
  assert.equal(rl.check('ip2').allowed, true);
  rl.dispose();
});

test('HTTP API endpoints enforce auth, persist games, and report dbOk in /api/health', async () => {
  const server = createServerApp({ dbPath: ':memory:', maxRooms: 2 });
  await new Promise((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${base}/api/health`, {
      headers: { 'X-Forwarded-Proto': 'https' }
    });
    assert.equal(healthRes.status, 200);
    assert.ok(healthRes.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
    assert.equal(healthRes.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(healthRes.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(healthRes.headers.get('x-permitted-cross-domain-policies'), 'none');
    assert.equal(healthRes.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    assert.equal(healthRes.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains');
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.dbOk, true);

    const regRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Tester1', password: 'password123' })
    });
    assert.equal(regRes.status, 201);
    const setCookie = regRes.headers.get('set-cookie');
    assert.ok(setCookie?.includes('HttpOnly'));
    const cookieHeader = setCookie.split(';')[0];

    const meRes = await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookieHeader } });
    const me = await meRes.json();
    assert.equal(me.user.username, 'Tester1');

    const botRes = await fetch(`${base}/api/games/bot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        playerColor: 'w',
        botName: 'Sepp',
        botElo: 250,
        result: '1-0',
        reason: 'checkmate',
        pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
        movesCount: 7
      })
    });
    assert.equal(botRes.status, 201);

    const lbRes = await fetch(`${base}/api/leaderboard?category=blitz`, {
      headers: { Origin: 'https://terfens.me' }
    });
    assert.equal(lbRes.headers.get('access-control-allow-origin'), 'https://terfens.me');
    const lb = await lbRes.json();
    assert.equal(lb.items[0].username, 'Tester1');

    const lbBad = await fetch(`${base}/api/leaderboard?category=blitz`, {
      headers: { Origin: 'https://evil.example' }
    });
    assert.equal(lbBad.headers.get('access-control-allow-origin'), null);

    const gamesRes = await fetch(`${base}/api/games?mine=1`, { headers: { Cookie: cookieHeader } });
    const games = await gamesRes.json();
    assert.equal(games.items.length, 1);

    const logoutRes = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookieHeader } });
    assert.equal(logoutRes.status, 200);
    const meAfter = await (await fetch(`${base}/api/auth/me`, { headers: { Cookie: cookieHeader } })).json();
    assert.equal(meAfter.user, null);
  } finally {
    await new Promise((resolve) => server.io.close(() => server.httpServer.close(resolve)));
    server.dispose();
  }
});

test('serves HTML with no-store and CSS/JS with no-cache in production mode', async () => {
  const server = createServerApp({ dbPath: ':memory:', nodeEnv: 'production' });
  await new Promise((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const htmlCc = htmlRes.headers.get('cache-control') || '';
    assert.match(htmlCc, /no-store/);
    assert.doesNotMatch(htmlCc, /max-age=3600/);

    const cssRes = await fetch(`${base}/styles.css`);
    assert.equal(cssRes.status, 200);
    const cssCc = cssRes.headers.get('cache-control') || '';
    assert.match(cssCc, /no-cache/);
    assert.doesNotMatch(cssCc, /max-age=3600/);

    const jsRes = await fetch(`${base}/app.js`);
    assert.equal(jsRes.status, 200);
    const jsCc = jsRes.headers.get('cache-control') || '';
    assert.match(jsCc, /no-cache/);
    assert.doesNotMatch(jsCc, /max-age=3600/);

    const fallbackRes = await fetch(`${base}/some-spa-route`);
    assert.equal(fallbackRes.status, 200);
    const fallbackCc = fallbackRes.headers.get('cache-control') || '';
    assert.match(fallbackCc, /no-store/);
  } finally {
    await new Promise((resolve) => server.io.close(() => server.httpServer.close(resolve)));
    server.dispose();
  }
});
