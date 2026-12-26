import test from "node:test";
import assert from "node:assert/strict";
import { createWakeHandler, KV_KEY, MAX_REQUESTS_PER_HOUR, WINDOW_MS } from "./worker.js";

function createFakeKv() {
  const store = new Map();
  return {
    store,
    async get(key, type) {
      const val = store.get(key);
      if (val === undefined) return null;
      return type === "json" ? JSON.parse(val) : val;
    },
    async put(key, value) {
      store.set(key, String(value));
    }
  };
}

function makeRequest(method = "POST", { origin = "https://terfens.me", body = null } = {}) {
  const headers = {};
  if (origin !== null) headers.Origin = origin;
  if (body !== null) headers["Content-Type"] = "application/json";
  return new Request("https://terfens.me/api/wake", {
    method,
    headers,
    body: body === null ? undefined : JSON.stringify(body)
  });
}

test("allows first 3 requests per hour, sends German ntfy push, and blocks 4th until window expires", async () => {
  let now = Date.UTC(2026, 11, 22, 10, 0, 0);
  const calls = [];
  const kv = createFakeKv();
  const handler = createWakeHandler({
    nowFn: () => now,
    fetchFn: async (url, init) => {
      calls.push({ url, init });
      return new Response("ok", { status: 200 });
    }
  });
  const env = { WAKE_LIMIT: kv, NTFY_TOPIC: "terfens-wake-secret-1234" };

  for (let i = 1; i <= MAX_REQUESTS_PER_HOUR; i += 1) {
    const res = await handler(makeRequest("POST", { body: { source: i === 2 ? "live-offline" : "projects" } }), env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), "https://terfens.me");
    assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(res.headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(res.headers.get("X-Frame-Options"), "DENY");
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.used, i);
    assert.equal(json.remaining, MAX_REQUESTS_PER_HOUR - i);
    now += 5000;
  }

  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, "https://ntfy.sh/terfens-wake-secret-1234");
  assert.equal(calls[0].init.headers.Title, "Terfens-Server einschalten!");
  assert.equal(calls[0].init.headers.Priority, "4");
  assert.match(calls[0].init.body, /deinen Terfens-Server einzuschalten/);
  assert.match(calls[0].init.body, /1\/3 diese Stunde/);
  assert.match(calls[1].init.body, /Live-Status zeigte offline/);
  assert.ok(kv.store.has(KV_KEY));

  // 4th request within same hour must be rate-limited without calling ntfy
  const blocked = await handler(makeRequest("POST"), env);
  assert.equal(blocked.status, 429);
  const retryAfter = Number(blocked.headers.get("Retry-After"));
  assert.ok(Number.isFinite(retryAfter) && retryAfter > 0 && retryAfter <= 3600);
  const blockedJson = await blocked.json();
  assert.equal(blockedJson.ok, false);
  assert.equal(blockedJson.error, "rate_limited");
  assert.equal(blockedJson.remaining, 0);
  assert.equal(calls.length, 3);

  // Advance clock past the 1-hour window from the first request
  now = Date.UTC(2026, 11, 22, 10, 0, 0) + WINDOW_MS + 1000;
  const afterWindow = await handler(makeRequest("POST"), env);
  assert.equal(afterWindow.status, 200);
  const afterJson = await afterWindow.json();
  assert.equal(afterJson.ok, true);
  assert.equal(afterJson.used, 3);
  assert.equal(afterJson.remaining, 0);
  assert.equal(calls.length, 4);
});

test("rejects missing or foreign Origin with 403 and non-POST with 405", async () => {
  const handler = createWakeHandler({ fetchFn: async () => new Response("ok", { status: 200 }) });
  const env = { NTFY_TOPIC: "terfens-wake-secret-1234" };

  const getRes = await handler(makeRequest("GET"), env);
  assert.equal(getRes.status, 405);
  assert.equal(getRes.headers.get("Allow"), "POST, OPTIONS");

  const noOriginRes = await handler(makeRequest("POST", { origin: null }), env);
  assert.equal(noOriginRes.status, 403);

  const foreignRes = await handler(makeRequest("POST", { origin: "https://evil.example" }), env);
  assert.equal(foreignRes.status, 403);

  const preflightOk = await handler(makeRequest("OPTIONS", { origin: "https://www.terfens.me" }), env);
  assert.equal(preflightOk.status, 204);
  assert.equal(preflightOk.headers.get("Access-Control-Allow-Origin"), "https://www.terfens.me");

  const subdomainOk = await handler(makeRequest("OPTIONS", { origin: "https://schach.terfens.me" }), env);
  assert.equal(subdomainOk.status, 204);
  assert.equal(subdomainOk.headers.get("Access-Control-Allow-Origin"), "https://schach.terfens.me");
});

test("returns 503 when NTFY_TOPIC is missing and 502 without consuming quota on upstream failure", async () => {
  const kv = createFakeKv();
  let shouldFail = true;
  const handler = createWakeHandler({
    fetchFn: async () => new Response(shouldFail ? "boom" : "ok", { status: shouldFail ? 500 : 200 })
  });

  const missingTopic = await handler(makeRequest("POST"), { WAKE_LIMIT: kv });
  assert.equal(missingTopic.status, 503);

  const env = { WAKE_LIMIT: kv, NTFY_TOPIC: "terfens-wake-secret-1234" };
  const upstreamErr = await handler(makeRequest("POST"), env);
  assert.equal(upstreamErr.status, 502);
  assert.equal(kv.store.has(KV_KEY), false);

  shouldFail = false;
  const okRes = await handler(makeRequest("POST"), env);
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.used, 1);
  assert.equal(okJson.remaining, 2);
});

test("accepts sleep-proxy source with allowlisted service name and includes it in ntfy message", async () => {
  const calls = [];
  const kv = createFakeKv();
  const handler = createWakeHandler({
    fetchFn: async (url, init) => {
      calls.push({ url, init });
      return new Response("ok", { status: 200 });
    }
  });
  const env = { WAKE_LIMIT: kv, NTFY_TOPIC: "terfens-wake-secret-1234" };

  const res = await handler(
    makeRequest("POST", {
      origin: "https://chat.terfens.me",
      body: { source: "sleep-proxy", service: "Terfens Chat" }
    }),
    env
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "https://chat.terfens.me");
  assert.equal(calls.length, 1);
  assert.match(calls[0].init.body, /für Terfens Chat/);
});
