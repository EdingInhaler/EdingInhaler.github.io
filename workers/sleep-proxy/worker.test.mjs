import test from "node:test";
import assert from "node:assert/strict";
import { createSleepProxyHandler } from "./worker.js";

test("passes through healthy origin responses untouched", async () => {
  const handler = createSleepProxyHandler({
    fetchFn: async () => new Response("live app", { status: 200 })
  });
  const res = await handler(new Request("https://schach.terfens.me/"));
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "live app");
});

test("returns branded HTML sleep page on HTTP 530 with service name and wake button", async () => {
  const handler = createSleepProxyHandler({
    fetchFn: async () => new Response("error 1033", { status: 530 })
  });
  const res = await handler(
    new Request("https://schach.terfens.me/", {
      headers: { Accept: "text/html" }
    })
  );
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
  const html = await res.text();
  assert.ok(html.includes("Terfens Schach ist gerade offline"));
  assert.ok(html.includes('data-service-name="Terfens Schach"'));
  assert.ok(html.includes("https://terfens.me/api/wake"));
  assert.ok(!html.includes("admin"));
});

test("intercepts HTTP 521 origin-down and renders branded offline page for Terfens Chat", async () => {
  const handler = createSleepProxyHandler({
    fetchFn: async () => new Response("web server is down", { status: 521 })
  });
  const res = await handler(
    new Request("https://chat.terfens.me/", {
      headers: { Accept: "text/html" }
    })
  );
  assert.equal(res.status, 503);
  const html = await res.text();
  assert.ok(html.includes("Terfens Chat ist gerade offline"));
  assert.ok(html.includes('data-service-name="Terfens Chat"'));
  assert.ok(html.includes("Server ausgeschaltet"));
});

test("returns JSON 503 for API requests when origin is offline or throws", async () => {
  const handler = createSleepProxyHandler({
    fetchFn: async () => {
      throw new Error("connection refused");
    }
  });
  const res = await handler(
    new Request("https://guessr-api.terfens.me/api/terfens-live", {
      headers: { Accept: "application/json" }
    })
  );
  assert.equal(res.status, 503);
  const data = await res.json();
  assert.deepEqual(data, { ok: false, offline: true, service: "TerfensGuessr API" });
});

test("returns empty 503 on HEAD poll so client can check wake state cheaply", async () => {
  const handler = createSleepProxyHandler({
    fetchFn: async () => new Response("down", { status: 502 })
  });
  const res = await handler(new Request("https://chat.terfens.me/", { method: "HEAD" }));
  assert.equal(res.status, 503);
  assert.equal(await res.text(), "");
});
