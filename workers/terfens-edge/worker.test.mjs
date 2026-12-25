import test from "node:test";
import assert from "node:assert/strict";
import { createEdgeHandler } from "./worker.js";

test("applies strict HTTP security headers and strips wildcard CORS on HTML", async () => {
  const handler = createEdgeHandler({
    fetchFn: async () =>
      new Response("<!doctype html><html><body>OK</body></html>", {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          Server: "GitHub.com",
          "X-Powered-By": "Express",
          "X-GitHub-Request-Id": "ABC123"
        }
      })
  });

  const res = await handler(new Request("https://terfens.me/"));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Strict-Transport-Security"), "max-age=31536000; includeSubDomains");
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("X-Frame-Options"), "DENY");
  assert.equal(res.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(res.headers.get("Cross-Origin-Opener-Policy"), "same-origin");
  assert.equal(res.headers.get("Cross-Origin-Resource-Policy"), "same-origin");
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(res.headers.get("Server"), null);
  assert.equal(res.headers.get("X-Powered-By"), null);
  assert.equal(res.headers.get("X-GitHub-Request-Id"), null);
  assert.ok(res.headers.get("Content-Security-Policy")?.includes("frame-ancestors 'none'"));
  assert.ok(res.headers.get("Content-Security-Policy")?.includes("https://chat.terfens.me"));
});

test("applies route-aware CSP and strict /admin.html cache/robots headers", async () => {
  const handler = createEdgeHandler({
    fetchFn: async () =>
      new Response("<!doctype html><html><body>OK</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" }
      })
  });

  const guessr = await handler(new Request("https://terfens.me/guessr.html"));
  assert.ok(guessr.headers.get("Content-Security-Policy")?.includes("https://tile.openstreetmap.org"));
  assert.ok(guessr.headers.get("Content-Security-Policy")?.includes("https://maps.google.com"));

  const zeitreise = await handler(new Request("https://terfens.me/zeitreise.html"));
  assert.ok(zeitreise.headers.get("Content-Security-Policy")?.includes("https://tile.openstreetmap.org"));
  assert.ok(zeitreise.headers.get("Content-Security-Policy")?.includes("connect-src 'self'"));

  const quiz = await handler(new Request("https://terfens.me/quiz.html"));
  assert.ok(quiz.headers.get("Content-Security-Policy")?.includes("connect-src 'self'"));
  assert.ok(quiz.headers.get("Content-Security-Policy")?.includes("frame-src 'none'"));

  const ausfluege = await handler(new Request("https://terfens.me/ausfluege.html"));
  assert.ok(ausfluege.headers.get("Content-Security-Policy")?.includes("https://tile.openstreetmap.org"));

  const admin = await handler(new Request("https://terfens.me/admin.html"));
  assert.equal(admin.headers.get("Cache-Control"), "private, no-store");
  assert.equal(admin.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.ok(!admin.headers.get("Content-Security-Policy")?.includes("tile.openstreetmap.org"));
});

test("/api/geo returns Cloudflare cf metadata without external requests", async () => {
  let calledFetch = false;
  const handler = createEdgeHandler({
    fetchFn: async () => {
      calledFetch = true;
      return new Response("unexpected", { status: 500 });
    }
  });

  const req = new Request("https://terfens.me/api/geo");
  Object.defineProperty(req, "cf", {
    value: { country: "AT", region: "Tyrol", city: "Terfens" }
  });
  const res = await handler(req);
  assert.equal(res.status, 200);
  assert.equal(calledFetch, false);
  const data = await res.json();
  assert.deepEqual(data, { ok: true, country: "AT", region: "Tyrol", city: "Terfens" });
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
});

test("/api/status caches health check for 60s and handles offline origin cleanly", async () => {
  let now = 1_000_000;
  let calls = 0;
  let shouldSucceed = true;
  const handler = createEdgeHandler({
    nowFn: () => now,
    fetchFn: async () => {
      calls += 1;
      if (!shouldSucceed) throw new Error("timeout");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  });

  const r1 = await handler(new Request("https://terfens.me/api/status"));
  const d1 = await r1.json();
  assert.equal(d1.ok, true);
  assert.equal(d1.serverOnline, true);
  assert.equal(calls, 1);

  // Within 60s: served from cache
  now += 30_000;
  const r2 = await handler(new Request("https://terfens.me/api/status"));
  assert.equal((await r2.json()).serverOnline, true);
  assert.equal(calls, 1);

  // After 60s: re-checks and reports offline on error
  now += 31_000;
  shouldSucceed = false;
  const r3 = await handler(new Request("https://terfens.me/api/status"));
  assert.equal((await r3.json()).serverOnline, false);
  assert.equal(calls, 2);
});
