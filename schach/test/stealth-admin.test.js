import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeAdminPath } from '../server/admin/admin-router.js';

process.env.SCHACH_NO_LISTEN = '1';
const { createServerApp } = await import('../server/main.js');
const schachRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('normalizeAdminPath enforces stealth slug rules and blocks reserved prefixes', () => {
  assert.equal(normalizeAdminPath(''), '');
  assert.equal(normalizeAdminPath('short'), '');
  assert.equal(normalizeAdminPath('api'), '');
  assert.equal(normalizeAdminPath('/socket.io/'), '');
  assert.equal(normalizeAdminPath('invalid path with spaces'), '');
  assert.equal(normalizeAdminPath('/ctrl_9f8e7d6c5b4a/'), 'ctrl_9f8e7d6c5b4a');
});

test('stealth admin panel is disabled by default when env vars are unset', async () => {
  const server = createServerApp({ dbPath: ':memory:', adminPath: '', adminToken: '' });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const res = await fetch(`${base}/api/admin/overview`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.error, 'Not found');
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('stealth admin serves secret UI with noindex/no-store headers and enforces full moderation lifecycle', async () => {
  const secretPath = 'ctrl_test_9a8b7c6d5e4f';
  const secretToken = 'super-secret-admin-token-123456';
  const server = createServerApp({
    dbPath: ':memory:',
    adminPath: secretPath,
    adminToken: secretToken
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const adminBase = `${base}/${secretPath}`;

  try {
    // Secret HTML page responds with stealth headers
    const pageRes = await fetch(adminBase);
    assert.equal(pageRes.status, 200);
    assert.equal(pageRes.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive');
    assert.match(pageRes.headers.get('cache-control') || '', /no-store/);
    assert.equal(pageRes.headers.get('referrer-policy'), 'no-referrer');
    const html = await pageRes.text();
    assert.ok(html.includes(`data-base-path="/${secretPath}"`));

    // Unauthenticated API access rejected
    const unauthOverview = await fetch(`${adminBase}/api/overview`);
    assert.equal(unauthOverview.status, 401);

    // Wrong token rejected
    const badLogin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'wrong-token-value-123456' })
    });
    assert.equal(badLogin.status, 401);

    // Valid login sets HttpOnly SameSite=Strict cookie scoped to secret path
    const goodLogin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secretToken })
    });
    assert.equal(goodLogin.status, 200);
    const setCookie = goodLogin.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Strict'));
    assert.ok(setCookie.includes(`Path=/${secretPath}`));
    const adminCookie = setCookie.split(';')[0];

    // Create a player account, flag it, and file a report
    const regRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.10' },
      body: JSON.stringify({ username: 'SuspectOne', password: 'password123' })
    });
    assert.equal(regRes.status, 201);
    const playerCookie = regRes.headers.get('set-cookie').split(';')[0];
    const { user: player } = await regRes.json();

    const repUserRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.11' },
      body: JSON.stringify({ username: 'ReporterOne', password: 'password123' })
    });
    assert.equal(repUserRes.status, 201);
    const reporterCookie = repUserRes.headers.get('set-cookie').split(';')[0];

    server.db.recordFairPlayFlag({
      gameId: 'TESTG1',
      userId: player.id,
      score: 78,
      reasons: ['frequent_tab_switching'],
      stats: { tabSwitches: 8 }
    });

    const repRes = await fetch(`${base}/api/fairplay/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: reporterCookie },
      body: JSON.stringify({ gameId: 'TESTG1', reason: 'engine', details: 'Verdächtig' })
    });
    assert.equal(repRes.status, 201);
    const { report } = await repRes.json();

    // Overview & fairplay endpoints
    const ovRes = await fetch(`${adminBase}/api/overview`, { headers: { Cookie: adminCookie } });
    assert.equal(ovRes.status, 200);
    const ov = await ovRes.json();
    assert.equal(ov.stats.totalUsers, 2);
    assert.equal(ov.stats.totalFlags, 1);
    assert.equal(ov.stats.openReports, 1);

    const fpRes = await fetch(`${adminBase}/api/fairplay`, { headers: { Cookie: adminCookie } });
    assert.equal(fpRes.status, 200);
    const fp = await fpRes.json();
    assert.equal(fp.flags.length, 1);
    assert.equal(fp.reports.length, 1);

    // Users list
    const usersRes = await fetch(`${adminBase}/api/users?q=suspect`, { headers: { Cookie: adminCookie } });
    assert.equal(usersRes.status, 200);
    const usersData = await usersRes.json();
    assert.equal(usersData.items.length, 1);
    assert.equal(usersData.items[0].username, 'SuspectOne');

    // Restrict & unrestrict
    const restrictRes = await fetch(`${adminBase}/api/users/${player.id}/restrict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ restricted: true })
    });
    assert.equal(restrictRes.status, 200);
    assert.equal((await restrictRes.json()).user.fairplayRestricted, true);

    // Clear flags
    const clearRes = await fetch(`${adminBase}/api/users/${player.id}/clear-flags`, {
      method: 'POST',
      headers: { Cookie: adminCookie }
    });
    assert.equal(clearRes.status, 200);
    const cleared = (await clearRes.json()).user;
    assert.equal(cleared.fairplayWarnings, 0);
    assert.equal(cleared.fairplayRestricted, false);

    // Ban invalidates existing user session and blocks subsequent login with 403
    const banRes = await fetch(`${adminBase}/api/users/${player.id}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ banned: true, reason: 'Engine-Nutzung' })
    });
    assert.equal(banRes.status, 200);
    assert.equal((await banRes.json()).user.banned, true);

    const meAfterBan = await fetch(`${base}/api/auth/me`, { headers: { Cookie: playerCookie } });
    assert.equal((await meAfterBan.json()).user, null);

    const loginAfterBan = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'SuspectOne', password: 'password123' })
    });
    assert.equal(loginAfterBan.status, 403);
    assert.equal((await loginAfterBan.json()).banned, true);

    // Unban restores login
    const unbanRes = await fetch(`${adminBase}/api/users/${player.id}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ banned: false })
    });
    assert.equal(unbanRes.status, 200);
    assert.equal((await unbanRes.json()).user.banned, false);

    const loginAfterUnban = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'SuspectOne', password: 'password123' })
    });
    assert.equal(loginAfterUnban.status, 200);

    // Report status update
    const repStatusRes = await fetch(`${adminBase}/api/reports/${report.id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'reviewed' })
    });
    assert.equal(repStatusRes.status, 200);
    assert.equal((await repStatusRes.json()).report.status, 'reviewed');

    // Delete user
    const delRes = await fetch(`${adminBase}/api/users/${player.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    assert.equal(delRes.status, 200);
    assert.equal(server.db.getUserPublicById(player.id), null);

    // Audit log captured all actions
    const auditRes = await fetch(`${adminBase}/api/audit`, { headers: { Cookie: adminCookie } });
    assert.equal(auditRes.status, 200);
    const { items: auditItems } = await auditRes.json();
    const actions = new Set(auditItems.map((a) => a.action));
    assert.ok(actions.has('admin_login'));
    assert.ok(actions.has('admin_login_failed'));
    assert.ok(actions.has('user_restrict'));
    assert.ok(actions.has('user_clear_flags'));
    assert.ok(actions.has('user_ban'));
    assert.ok(actions.has('user_unban'));
    assert.ok(actions.has('report_status'));
    assert.ok(actions.has('user_delete'));
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('public build output and service worker do not leak any admin files or references', () => {
  const pubDir = resolve(schachRoot, 'server/public');
  if (!existsSync(pubDir)) return;
  const entries = readdirSync(pubDir);
  assert.ok(!entries.some((name) => name.toLowerCase().includes('admin')), `Found admin file in server/public: ${entries.join(', ')}`);
  const swPath = resolve(pubDir, 'sw.js');
  if (existsSync(swPath)) {
    const swText = readFileSync(swPath, 'utf8');
    assert.ok(!swText.toLowerCase().includes('admin'), 'sw.js must not reference admin assets');
  }
});

test('enforces 1 account per IP and releases slot when account is deleted', async () => {
  const secretPath = 'ctrl_ip_limit_123456';
  const secretToken = 'super-secret-ip-limit-token-99';
  const server = createServerApp({
    dbPath: ':memory:',
    adminPath: secretPath,
    adminToken: secretToken,
    maxAccountsPerIp: 1
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const r1 = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
      body: JSON.stringify({ username: 'FirstAcc', password: 'password123' })
    });
    assert.equal(r1.status, 201);
    const { user: first } = await r1.json();

    // Same IP blocked with 403 IP_ACCOUNT_LIMIT
    const r2 = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
      body: JSON.stringify({ username: 'SecondAcc', password: 'password123' })
    });
    assert.equal(r2.status, 403);
    assert.equal((await r2.json()).code, 'IP_ACCOUNT_LIMIT');

    // Different IP allowed
    const r3 = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.6' },
      body: JSON.stringify({ username: 'OtherIpAcc', password: 'password123' })
    });
    assert.equal(r3.status, 201);

    // Deleting first user frees IP slot
    assert.equal(server.db.deleteUserById(first.id), true);
    const r4 = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
      body: JSON.stringify({ username: 'RebornAcc', password: 'password123' })
    });
    assert.equal(r4.status, 201);
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('IP bans block HTTP API and Socket.IO handshake, keep /api/health & admin open, and unban cleanly', async () => {
  const secretPath = 'ctrl_ipban_98765432';
  const secretToken = 'super-secret-ipban-token-12345';
  const bannedIp = '198.51.100.77';
  const server = createServerApp({
    dbPath: ':memory:',
    adminPath: secretPath,
    adminToken: secretToken,
    maxAccountsPerIp: 1
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const adminBase = `${base}/${secretPath}`;
  try {
    const loginAdmin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secretToken })
    });
    assert.equal(loginAdmin.status, 200);
    const adminCookie = loginAdmin.headers.get('set-cookie').split(';')[0];

    // Ban IP
    const banRes = await fetch(`${adminBase}/api/ip-bans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ ip: bannedIp, reason: 'Missbrauch', durationHours: 24 })
    });
    assert.equal(banRes.status, 201);
    const { ban } = await banRes.json();
    assert.equal(ban.ip, bannedIp);

    // Health stays accessible
    const healthRes = await fetch(`${base}/api/health`, {
      headers: { 'CF-Connecting-IP': bannedIp }
    });
    assert.equal(healthRes.status, 200);

    // Register & login blocked with 403 ipBanned
    const regBlocked = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': bannedIp },
      body: JSON.stringify({ username: 'BlockedUser', password: 'password123' })
    });
    assert.equal(regBlocked.status, 403);
    assert.equal((await regBlocked.json()).ipBanned, true);

    const loginBlocked = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': bannedIp },
      body: JSON.stringify({ username: 'BlockedUser', password: 'password123' })
    });
    assert.equal(loginBlocked.status, 403);
    assert.equal((await loginBlocked.json()).ipBanned, true);

    // Socket.IO handshake rejected with IP_BANNED
    const wsOpen = await fetch(`${base}/socket.io/?EIO=4&transport=polling`, {
      headers: { 'CF-Connecting-IP': bannedIp }
    });
    const sid = JSON.parse((await wsOpen.text()).slice(1)).sid;
    await fetch(`${base}/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'CF-Connecting-IP': bannedIp },
      body: '40'
    });
    const wsPoll = await (await fetch(`${base}/socket.io/?EIO=4&transport=polling&sid=${encodeURIComponent(sid)}`, {
      headers: { 'CF-Connecting-IP': bannedIp }
    })).text();
    assert.ok(wsPoll.includes('IP_BANNED'), `expected IP_BANNED, got: ${wsPoll}`);

    // Unban restores access
    const unbanRes = await fetch(`${adminBase}/api/ip-bans/${ban.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie }
    });
    assert.equal(unbanRes.status, 200);

    const regAllowed = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': bannedIp },
      body: JSON.stringify({ username: 'UnbannedUser', password: 'password123' })
    });
    assert.equal(regAllowed.status, 201);

    // Audit log recorded ip_ban and ip_unban
    const auditRes = await fetch(`${adminBase}/api/audit`, { headers: { Cookie: adminCookie } });
    const actions = new Set((await auditRes.json()).items.map((a) => a.action));
    assert.ok(actions.has('ip_ban'));
    assert.ok(actions.has('ip_unban'));
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('admin accounts have full ban/restrict/kick/delete immunity, access /api/mod & stealth panel, and cannot promote others', async () => {
  const secretPath = 'ctrl_admin_role_12345';
  const secretToken = 'super-secret-owner-token-99999';
  const server = createServerApp({
    dbPath: ':memory:',
    adminPath: secretPath,
    adminToken: secretToken,
    maxAccountsPerIp: 1
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const adminBase = `${base}/${secretPath}`;

  try {
    // Owner login
    const ownerLogin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secretToken })
    });
    const ownerCookie = ownerLogin.headers.get('set-cookie').split(';')[0];

    // Register two normal users
    const rAdmin = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.20' },
      body: JSON.stringify({ username: 'BossUser', password: 'password123' })
    });
    const adminUserCookie = rAdmin.headers.get('set-cookie').split(';')[0];
    const { user: boss } = await rAdmin.json();

    const rNorm = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.21' },
      body: JSON.stringify({ username: 'NormalUser', password: 'password123' })
    });
    const normalCookie = rNorm.headers.get('set-cookie').split(';')[0];
    const { user: normal } = await rNorm.json();

    // Non-admin rejected on /api/mod/*
    const normMod = await fetch(`${base}/api/mod/overview`, { headers: { Cookie: normalCookie } });
    assert.equal(normMod.status, 403);

    // Owner promotes BossUser to Admin
    const promoteRes = await fetch(`${adminBase}/api/users/${boss.id}/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ isAdmin: true })
    });
    assert.equal(promoteRes.status, 200);
    assert.equal((await promoteRes.json()).user.isAdmin, true);

    // Admin immunity: 3+ fair-play flags do NOT auto-restrict BossUser
    for (let i = 1; i <= 4; i += 1) {
      const flag = server.db.recordFairPlayFlag({ gameId: `FG${i}`, userId: boss.id, score: 92, reasons: ['robotic_move_cadence'] });
      assert.equal(flag.restricted, false);
    }

    // Admin immunity: ban, restrict, kick, delete all return 403
    const tryBan = await fetch(`${adminBase}/api/users/${boss.id}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ banned: true, reason: 'test' })
    });
    assert.equal(tryBan.status, 403);

    const tryRestrict = await fetch(`${adminBase}/api/users/${boss.id}/restrict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ restricted: true })
    });
    assert.equal(tryRestrict.status, 403);

    const tryKick = await fetch(`${adminBase}/api/users/${boss.id}/kick`, {
      method: 'POST',
      headers: { Cookie: ownerCookie }
    });
    assert.equal(tryKick.status, 403);

    const tryDelete = await fetch(`${adminBase}/api/users/${boss.id}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie }
    });
    assert.equal(tryDelete.status, 403);

    // Promoted Admin can access Stealth Admin Panel via schach_sid (role === 'admin')
    const meStealth = await fetch(`${adminBase}/api/me`, { headers: { Cookie: adminUserCookie } });
    const meData = await meStealth.json();
    assert.equal(meData.authenticated, true);
    assert.equal(meData.role, 'admin');

    // Promoted Admin CANNOT promote/demote others
    const tryPromote = await fetch(`${adminBase}/api/users/${normal.id}/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminUserCookie },
      body: JSON.stringify({ isAdmin: true })
    });
    assert.equal(tryPromote.status, 403);

    // Promoted Admin can use /api/mod/* to ban NormalUser
    const modOverview = await fetch(`${base}/api/mod/overview`, { headers: { Cookie: adminUserCookie } });
    assert.equal(modOverview.status, 200);
    const modBan = await fetch(`${base}/api/mod/users/${normal.id}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminUserCookie },
      body: JSON.stringify({ banned: true, reason: 'Beleidigung' })
    });
    assert.equal(modBan.status, 200);
    assert.equal((await modBan.json()).user.banned, true);

    // Audit log records grant and admin actor name
    const auditRes = await fetch(`${base}/api/mod/audit`, { headers: { Cookie: adminUserCookie } });
    const auditItems = (await auditRes.json()).items;
    assert.ok(auditItems.some((a) => a.action === 'user_admin_grant'));
    assert.ok(auditItems.some((a) => a.action === 'user_ban' && a.details.includes('[BossUser]')));
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('cross-subdomain SSO sets Domain=.terfens.me and returns credentialed CORS for terfens.me', async () => {
  const server = createServerApp({
    dbPath: ':memory:',
    cookieDomain: '.terfens.me',
    nodeEnv: 'production'
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Preflight OPTIONS
    const pre = await fetch(`${base}/api/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://terfens.me',
        'X-Forwarded-Host': 'schach.terfens.me',
        'X-Forwarded-Proto': 'https'
      }
    });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'https://terfens.me');
    assert.equal(pre.headers.get('access-control-allow-credentials'), 'true');

    // Register via terfens.me Origin
    const reg = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://terfens.me',
        'X-Forwarded-Host': 'schach.terfens.me',
        'X-Forwarded-Proto': 'https',
        'CF-Connecting-IP': '203.0.113.88'
      },
      body: JSON.stringify({ username: 'SsoUser', password: 'password123' })
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.headers.get('access-control-allow-origin'), 'https://terfens.me');
    assert.equal(reg.headers.get('access-control-allow-credentials'), 'true');
    const cookie = reg.headers.get('set-cookie') || '';
    assert.ok(cookie.includes('Domain=.terfens.me'), `Expected Domain=.terfens.me, got: ${cookie}`);
    assert.ok(cookie.includes('HttpOnly'));
    assert.ok(cookie.includes('SameSite=Lax'));
    assert.ok(cookie.includes('Secure'));
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('supports temporary account bans with auto-expiry, chat mute + immunity, shared-IP detail, live settings, and audit filter', async () => {
  const secretPath = 'ctrl_upgrades_123456';
  const secretToken = 'super-secret-upgrades-token-42';
  const server = createServerApp({
    dbPath: ':memory:',
    adminPath: secretPath,
    adminToken: secretToken,
    maxAccountsPerIp: 2
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const adminBase = `${base}/${secretPath}`;

  try {
    const ownerLogin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secretToken })
    });
    const ownerCookie = ownerLogin.headers.get('set-cookie').split(';')[0];

    // Register two users from the same IP (maxAccountsPerIp: 2)
    const r1 = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.50' },
      body: JSON.stringify({ username: 'AltOne', password: 'password123' })
    });
    const { user: u1 } = await r1.json();
    const r2 = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.50' },
      body: JSON.stringify({ username: 'AltTwo', password: 'password123' })
    });
    const { user: u2 } = await r2.json();

    // Shared-IP multi-account detection in /detail
    const detailRes = await fetch(`${adminBase}/api/users/${u1.id}/detail`, { headers: { Cookie: ownerCookie } });
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    assert.ok(detail.sharedIpUsers.some((s) => s.username === 'AltTwo'));

    // Temporary ban + auto-expiry
    const banRes = await fetch(`${adminBase}/api/users/${u1.id}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ banned: true, reason: 'Timeout', durationHours: 24 })
    });
    assert.equal(banRes.status, 200);
    const bannedUser = (await banRes.json()).user;
    assert.equal(bannedUser.banned, true);
    assert.ok(bannedUser.banExpiresAt > Date.now());

    // Force ban_expires_at into the past and verify login auto-unbans
    server.db.db.prepare('UPDATE users SET ban_expires_at = ? WHERE id = ?').run(Date.now() - 1000, u1.id);
    const loginAfterExpiry = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.50' },
      body: JSON.stringify({ username: 'AltOne', password: 'password123' })
    });
    assert.equal(loginAfterExpiry.status, 200);
    assert.equal((await loginAfterExpiry.json()).user.banned, false);

    // Chat mute works & admin is immune
    const muteRes = await fetch(`${adminBase}/api/users/${u1.id}/mute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ muted: true, durationHours: 12 })
    });
    assert.equal(muteRes.status, 200);
    assert.equal((await muteRes.json()).user.isChatMuted, true);

    await fetch(`${adminBase}/api/users/${u2.id}/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ isAdmin: true })
    });
    const muteAdmin = await fetch(`${adminBase}/api/users/${u2.id}/mute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ muted: true, durationHours: 12 })
    });
    assert.equal(muteAdmin.status, 403);

    // Live settings: announcement & pause registrations
    const setRes = await fetch(`${adminBase}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ announcement: 'Wartung um 23:00', registrationsPaused: true, maxAccountsPerIp: 1 })
    });
    assert.equal(setRes.status, 200);

    const annRes = await fetch(`${base}/api/announcement`);
    assert.equal(annRes.status, 200);
    const ann = await annRes.json();
    assert.equal(ann.announcement, 'Wartung um 23:00');
    assert.equal(ann.registrationsPaused, true);

    const regPaused = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.99' },
      body: JSON.stringify({ username: 'BlockedReg', password: 'password123' })
    });
    assert.equal(regPaused.status, 403);
    assert.equal((await regPaused.json()).code, 'REGISTRATIONS_PAUSED');

    // Audit filter
    const auditMute = await fetch(`${adminBase}/api/audit?action=user_mute&q=AltOne`, {
      headers: { Cookie: ownerCookie }
    });
    assert.equal(auditMute.status, 200);
    const muteItems = (await auditMute.json()).items;
    assert.equal(muteItems.length, 1);
    assert.equal(muteItems[0].action, 'user_mute');
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('admin upgrades: IP search/filter/sort, notes, password reset, elo adjust, PGN, clear-chat, IP whitelist, maintenance mode, and owner backup', async () => {
  const tmpDir = mkdtempSync(resolve(tmpdir(), 'schach-admin-test-'));
  const dbPath = resolve(tmpDir, 'test.sqlite');
  const secretPath = 'adm_upgrades_test_9911';
  const secretToken = 'super_secret_owner_token_123456';
  const server = createServerApp({
    dbPath,
    adminPath: secretPath,
    adminToken: secretToken,
    maxAccountsPerIp: 1,
    nodeEnv: 'development'
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const adminBase = `${base}/${secretPath}`;

  try {
    const ownerLogin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secretToken })
    });
    const ownerCookie = ownerLogin.headers.get('set-cookie').split(';')[0];

    // Register Alpha (regular user) and AdminGuy (promoted admin) on distinct IPs
    const rA = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.11' },
      body: JSON.stringify({ username: 'AlphaPlayer', password: 'oldpassword1' })
    });
    assert.equal(rA.status, 201);
    const alpha = (await rA.json()).user;
    const alphaCookie = rA.headers.get('set-cookie').split(';')[0];

    const rB = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.22' },
      body: JSON.stringify({ username: 'AdminGuy', password: 'adminpassword1' })
    });
    assert.equal(rB.status, 201);
    const adminGuy = (await rB.json()).user;
    const adminGuyCookie = rB.headers.get('set-cookie').split(';')[0];

    await fetch(`${adminBase}/api/users/${adminGuy.id}/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ isAdmin: true })
    });

    // IP search + filter + sort
    const ipSearch = await fetch(`${adminBase}/api/users?q=203.0.113.11`, { headers: { Cookie: ownerCookie } });
    const ipItems = (await ipSearch.json()).items;
    assert.equal(ipItems.length, 1);
    assert.equal(ipItems[0].username, 'AlphaPlayer');
    assert.equal(ipItems[0].online, false);

    const adminsOnly = await fetch(`${adminBase}/api/users?filter=admins`, { headers: { Cookie: ownerCookie } });
    const adminItems = (await adminsOnly.json()).items;
    assert.equal(adminItems.length, 1);
    assert.equal(adminItems[0].username, 'AdminGuy');

    // Admin Notes persistence
    const notesRes = await fetch(`${adminBase}/api/users/${alpha.id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ notes: 'Verwarnt wegen Stalling' })
    });
    assert.equal(notesRes.status, 200);
    const detRes = await fetch(`${adminBase}/api/users/${alpha.id}/detail`, { headers: { Cookie: ownerCookie } });
    assert.equal((await detRes.json()).user.adminNotes, 'Verwarnt wegen Stalling');

    // Elo adjustment + validation
    const badElo = await fetch(`${adminBase}/api/users/${alpha.id}/elo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ eloBlitz: 9999 })
    });
    assert.equal(badElo.status, 400);

    const goodElo = await fetch(`${adminBase}/api/users/${alpha.id}/elo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ eloBullet: 1350, eloBlitz: 1500, eloRapid: 1420 })
    });
    assert.equal(goodElo.status, 200);
    assert.equal((await goodElo.json()).user.eloBlitz, 1500);

    const sortedByElo = await fetch(`${adminBase}/api/users?sort=elo`, { headers: { Cookie: ownerCookie } });
    assert.equal((await sortedByElo.json()).items[0].username, 'AlphaPlayer');

    // Password reset: revokes session, temp password works, old fails
    const resetRes = await fetch(`${adminBase}/api/users/${alpha.id}/reset-password`, {
      method: 'POST',
      headers: { Cookie: ownerCookie }
    });
    assert.equal(resetRes.status, 200);
    const { tempPassword } = await resetRes.json();
    assert.ok(tempPassword && tempPassword.length >= 8);

    const meRevoked = await fetch(`${base}/api/auth/me`, { headers: { Cookie: alphaCookie } });
    assert.equal((await meRevoked.json()).user, null);

    const oldPwLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'AlphaPlayer', password: 'oldpassword1' })
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'AlphaPlayer', password: tempPassword })
    });
    assert.equal(newPwLogin.status, 200);

    // Non-owner admin cannot reset another admin's password
    const blockedReset = await fetch(`${base}/api/mod/users/${adminGuy.id}/reset-password`, {
      method: 'POST',
      headers: { Cookie: adminGuyCookie }
    });
    assert.equal(blockedReset.status, 403);

    // Game PGN endpoint
    server.db.recordGame({
      id: 'GM-PGN-1',
      whiteUserId: alpha.id,
      blackUserId: adminGuy.id,
      whiteName: 'AlphaPlayer',
      blackName: 'AdminGuy',
      timeControl: '3+2',
      category: 'blitz',
      result: '1-0',
      reason: 'checkmate',
      pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#',
      movesCount: 7,
      mode: 'online'
    });
    const pgnRes = await fetch(`${adminBase}/api/games/GM-PGN-1`, { headers: { Cookie: ownerCookie } });
    assert.equal(pgnRes.status, 200);
    assert.match((await pgnRes.json()).game.pgn, /Qxf7#/);

    // IP Whitelist allows >1 account from whitelisted IP
    const blockedDup = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.11' },
      body: JSON.stringify({ username: 'DupBlocked', password: 'password123' })
    });
    assert.equal(blockedDup.status, 403);

    const wlAdd = await fetch(`${adminBase}/api/ip-whitelist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ ip: '203.0.113.11', note: 'Schul-WLAN' })
    });
    assert.equal(wlAdd.status, 201);
    const wlEntry = (await wlAdd.json()).entry;

    const allowedDup = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.11' },
      body: JSON.stringify({ username: 'DupAllowed', password: 'password123' })
    });
    assert.equal(allowedDup.status, 201);

    const wlDel = await fetch(`${adminBase}/api/ip-whitelist/${wlEntry.id}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie }
    });
    assert.equal(wlDel.status, 200);

    // Maintenance mode blocks non-admin register/login, allows admin login, reported in /api/health
    const maintOn = await fetch(`${adminBase}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ maintenanceMode: true })
    });
    assert.equal(maintOn.status, 200);

    const health = await fetch(`${base}/api/health`);
    assert.equal((await health.json()).maintenanceMode, true);

    const regMaint = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.77' },
      body: JSON.stringify({ username: 'MaintBlocked', password: 'password123' })
    });
    assert.equal(regMaint.status, 503);

    const nonAdminLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'AlphaPlayer', password: tempPassword })
    });
    assert.equal(nonAdminLogin.status, 503);

    const adminLoginMaint = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'AdminGuy', password: 'adminpassword1' })
    });
    assert.equal(adminLoginMaint.status, 200);

    // Clear room chat returns 404 when missing and ok when room exists
    const clearMissing = await fetch(`${adminBase}/api/rooms/NOPE99/clear-chat`, {
      method: 'POST',
      headers: { Cookie: ownerCookie }
    });
    assert.equal(clearMissing.status, 404);
    server.games.games.set('RMCHAT', { id: 'RMCHAT', status: 'active', chat: [{ text: 'hi' }] });
    const clearOk = await fetch(`${adminBase}/api/rooms/RMCHAT/clear-chat`, {
      method: 'POST',
      headers: { Cookie: ownerCookie }
    });
    assert.equal(clearOk.status, 200);
    assert.equal(server.games.games.get('RMCHAT').chat.length, 0);

    // Owner-only SQLite backup returns valid SQLite header; non-owner admin gets 403
    const backupDenied = await fetch(`${adminBase}/api/backup`, { headers: { Cookie: adminGuyCookie } });
    assert.equal(backupDenied.status, 403);

    const backupOk = await fetch(`${adminBase}/api/backup`, { headers: { Cookie: ownerCookie } });
    assert.equal(backupOk.status, 200);
    const bytes = new Uint8Array(await backupOk.arrayBuffer());
    const header = Buffer.from(bytes.slice(0, 15)).toString('ascii');
    assert.equal(header, 'SQLite format 3');
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('new admin options: warnings, rename, chat toggle, anti-cheat level, room message, bulk actions, cleanup, season reset, and health/activity', async () => {
  const secretPath = 'adm_opts_test_7744';
  const secretToken = 'super_secret_owner_token_654321';
  const server = createServerApp({
    dbPath: ':memory:',
    adminPath: secretPath,
    adminToken: secretToken,
    maxAccountsPerIp: 5,
    nodeEnv: 'development'
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const adminBase = `${base}/${secretPath}`;

  try {
    const ownerLogin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secretToken })
    });
    const ownerCookie = ownerLogin.headers.get('set-cookie').split(';')[0];

    const reg = async (username, ip) => {
      const r = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify({ username, password: 'password123' })
      });
      assert.equal(r.status, 201);
      return (await r.json()).user;
    };

    const u1 = await reg('WarnMeUser', '198.51.100.1');
    const u2 = await reg('AdminTarget', '198.51.100.2');
    const u3 = await reg('OldEmptyAcc', '198.51.100.3');
    const u4 = await reg('BulkUserA', '198.51.100.4');
    const u5 = await reg('BulkUserB', '198.51.100.5');

    await fetch(`${adminBase}/api/users/${u2.id}/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ isAdmin: true })
    });

    // Warnings: works on regular user, blocked on admin
    const warnOk = await fetch(`${adminBase}/api/users/${u1.id}/warn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ reason: 'Bitte kein Stalling!' })
    });
    assert.equal(warnOk.status, 201);

    const warnAdmin = await fetch(`${adminBase}/api/users/${u2.id}/warn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ reason: 'Test' })
    });
    assert.equal(warnAdmin.status, 403);

    const detU1 = await (await fetch(`${adminBase}/api/users/${u1.id}/detail`, { headers: { Cookie: ownerCookie } })).json();
    assert.equal(detU1.warnings.length, 1);
    assert.equal(detU1.warnings[0].reason, 'Bitte kein Stalling!');

    // Rename: succeeds, rejects duplicate (409) & invalid (400)
    const renBad = await fetch(`${adminBase}/api/users/${u1.id}/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ username: 'a b' })
    });
    assert.equal(renBad.status, 400);

    const renDup = await fetch(`${adminBase}/api/users/${u1.id}/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ username: 'AdminTarget' })
    });
    assert.equal(renDup.status, 409);

    const renOk = await fetch(`${adminBase}/api/users/${u1.id}/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ username: 'RenamedUser' })
    });
    assert.equal(renOk.status, 200);
    assert.equal((await renOk.json()).user.username, 'RenamedUser');

    // Extended settings: globalChatDisabled & antiCheatLevel
    const setRes = await fetch(`${adminBase}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ globalChatDisabled: true, antiCheatLevel: 'log_only' })
    });
    assert.equal(setRes.status, 200);
    const savedSet = (await setRes.json()).settings;
    assert.equal(savedSet.globalChatDisabled, true);
    assert.equal(savedSet.antiCheatLevel, 'log_only');

    // Anti-cheat log_only should NOT auto-restrict even after 2 severe flags
    server.db.recordFairPlayFlag({ gameId: 'G1', userId: u1.id, score: 95, reasons: ['engine'] });
    const fpAfter = server.db.recordFairPlayFlag({ gameId: 'G2', userId: u1.id, score: 95, reasons: ['engine'] });
    assert.equal(fpAfter.restricted, false);

    // Switch to strict -> 1 severe flag auto-restricts
    await fetch(`${adminBase}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ antiCheatLevel: 'strict' })
    });
    const fpStrict = server.db.recordFairPlayFlag({ gameId: 'G3', userId: u4.id, score: 92, reasons: ['engine'] });
    assert.equal(fpStrict.restricted, true);

    // Room admin message
    server.games.games.set('MSG1', { id: 'MSG1', status: 'active', chat: [] });
    const msgRes = await fetch(`${adminBase}/api/rooms/MSG1/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ text: 'Bitte fair bleiben!' })
    });
    assert.equal(msgRes.status, 200);
    assert.equal(server.games.games.get('MSG1').chat.length, 1);
    assert.equal(server.games.games.get('MSG1').chat[0].role, 'admin');
    server.games.games.delete('MSG1');

    // Bulk action skips admin accounts
    const bulkRes = await fetch(`${adminBase}/api/users/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ userIds: [u2.id, u4.id, u5.id], action: 'ban', reason: 'Bulk test' })
    });
    assert.equal(bulkRes.status, 200);
    const bulkData = await bulkRes.json();
    assert.equal(bulkData.processed, 2);
    assert.equal(bulkData.skippedAdmins, 1);

    // Cleanup inactive users (>30d, 0 games, non-admin)
    server.db.db.prepare("UPDATE users SET created_at = datetime('now', '-45 days') WHERE id = ?").run(u3.id);
    const cleanRes = await fetch(`${adminBase}/api/users/cleanup-inactive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ minAgeDays: 30 })
    });
    assert.equal(cleanRes.status, 200);
    assert.equal((await cleanRes.json()).deletedCount, 1);
    assert.equal(server.db.getUserPublicById(u3.id), null);
    assert.ok(server.db.getUserPublicById(u2.id));

    // Season reset requires confirm: 'RESET'
    server.db.adjustUserElo(u1.id, { eloBlitz: 1650 });
    const badReset = await fetch(`${adminBase}/api/season-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ confirm: 'no' })
    });
    assert.equal(badReset.status, 400);

    const okReset = await fetch(`${adminBase}/api/season-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ confirm: 'RESET' })
    });
    assert.equal(okReset.status, 200);
    assert.equal(server.db.getUserPublicById(u1.id).eloBlitz, 1200);

    // Overview returns system health and 7-day activity
    const ovRes = await (await fetch(`${adminBase}/api/overview`, { headers: { Cookie: ownerCookie } })).json();
    assert.ok(typeof ovRes.system.rssMb === 'number' && ovRes.system.rssMb > 0);
    assert.ok(typeof ovRes.system.dbSizeMb === 'number');
    assert.equal(ovRes.activity7d.length, 7);
    assert.equal(ovRes.config.globalChatDisabled, true);
    assert.equal(ovRes.config.antiCheatLevel, 'strict');
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

test('supports games archive search/delete, idempotent Elo refund, ban with refundElo, and overview recentAudit', async () => {
  const secretPath = 'ctrl_pro_12345678';
  const secretToken = 'super-secret-pro-token-99';
  const server = createServerApp({
    dbPath: ':memory:',
    adminPath: secretPath,
    adminToken: secretToken,
    maxAccountsPerIp: 10
  });
  await new Promise((res) => server.httpServer.listen(0, '127.0.0.1', res));
  const { port } = server.httpServer.address();
  const base = `http://127.0.0.1:${port}`;
  const adminBase = `${base}/${secretPath}`;

  try {
    const ownerLogin = await fetch(`${adminBase}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: secretToken })
    });
    const ownerCookie = ownerLogin.headers.get('set-cookie').split(';')[0];

    const reg = async (username, ip) => {
      const r = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: JSON.stringify({ username, password: 'password123' })
      });
      return (await r.json()).user;
    };

    const cheater = await reg('CheaterPro', '198.51.100.71');
    const victim1 = await reg('HonestOne', '198.51.100.72');
    const victim2 = await reg('HonestTwo', '198.51.100.73');

    // Record online game 1: Cheater beats HonestOne
    const g1 = server.db.recordGame({
      id: 'PROGAME1',
      whiteUserId: cheater.id,
      blackUserId: victim1.id,
      whiteName: cheater.username,
      blackName: victim1.username,
      timeControl: '3+0',
      category: 'blitz',
      result: '1-0',
      reason: 'checkmate',
      pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
      opening: 'Scholar Mate',
      movesCount: 7,
      mode: 'online'
    });
    const lost1 = Math.abs(g1.blackEloDelta);
    assert.ok(lost1 > 0);
    const v1AfterLoss = server.db.getUserPublicById(victim1.id).eloBlitz;

    // Record bot game (should be excluded by mode=online filter)
    server.db.recordGame({
      id: 'PROBOT01',
      whiteUserId: cheater.id,
      blackUserId: null,
      whiteName: cheater.username,
      blackName: 'Bot',
      timeControl: '5+0',
      category: 'blitz',
      result: '1-0',
      reason: 'resign',
      pgn: '1. e4 e5 1-0',
      movesCount: 2,
      mode: 'bot'
    });

    // Search games archive
    const searchOnline = await (await fetch(`${adminBase}/api/games?q=HonestOne&mode=online`, {
      headers: { Cookie: ownerCookie }
    })).json();
    assert.equal(searchOnline.items.length, 1);
    assert.equal(searchOnline.items[0].id, 'PROGAME1');
    assert.equal(searchOnline.items[0].eloRefunded, false);

    // Refund Elo via dedicated endpoint
    const refRes1 = await fetch(`${adminBase}/api/users/${cheater.id}/refund-elo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ days: 30 })
    });
    assert.equal(refRes1.status, 200);
    const refData1 = await refRes1.json();
    assert.equal(refData1.gamesRefunded, 1);
    assert.equal(refData1.playersRefunded, 1);
    assert.equal(refData1.totalPointsRefunded, lost1);
    assert.equal(server.db.getUserPublicById(victim1.id).eloBlitz, v1AfterLoss + lost1);
    assert.equal(server.db.getGameById('PROGAME1').eloRefunded, true);

    // Idempotent 2nd call refunds 0
    const refRes2 = await (await fetch(`${adminBase}/api/users/${cheater.id}/refund-elo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ days: 30 })
    })).json();
    assert.equal(refRes2.gamesRefunded, 0);
    assert.equal(refRes2.totalPointsRefunded, 0);

    // Record online game 2: Cheater beats HonestTwo, then ban WITH refundElo: true
    const g2 = server.db.recordGame({
      id: 'PROGAME2',
      whiteUserId: victim2.id,
      blackUserId: cheater.id,
      whiteName: victim2.username,
      blackName: cheater.username,
      timeControl: '10+0',
      category: 'rapid',
      result: '0-1',
      reason: 'resign',
      pgn: '1. d4 d5 0-1',
      movesCount: 2,
      mode: 'online'
    });
    const lost2 = Math.abs(g2.whiteEloDelta);
    const v2AfterLoss = server.db.getUserPublicById(victim2.id).eloRapid;

    const banRes = await fetch(`${adminBase}/api/users/${cheater.id}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ banned: true, refundElo: true, reason: 'Engine' })
    });
    assert.equal(banRes.status, 200);
    const banData = await banRes.json();
    assert.equal(banData.user.banned, true);
    assert.equal(banData.eloRefund.gamesRefunded, 1);
    assert.equal(banData.eloRefund.totalPointsRefunded, lost2);
    assert.equal(server.db.getUserPublicById(victim2.id).eloRapid, v2AfterLoss + lost2);

    // Delete game from archive
    const delRes = await fetch(`${adminBase}/api/games/PROBOT01`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie }
    });
    assert.equal(delRes.status, 200);
    assert.equal(server.db.getGameById('PROBOT01'), null);

    // Overview includes recentAudit live feed
    const ov = await (await fetch(`${adminBase}/api/overview`, { headers: { Cookie: ownerCookie } })).json();
    assert.ok(Array.isArray(ov.recentAudit) && ov.recentAudit.length > 0 && ov.recentAudit.length <= 5);
    assert.ok(ov.recentAudit.some((a) => a.action === 'game_delete' && a.target === 'PROBOT01'));
  } finally {
    await new Promise((res) => server.io.close(() => server.httpServer.close(res)));
    server.dispose();
  }
});

