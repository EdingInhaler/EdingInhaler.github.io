import assert from "node:assert/strict";
import test from "node:test";
import worker, { resetRateLimits } from "./worker.js";

test("rejects missing/foreign origin, non-POST, and missing API key", async () => {
  resetRateLimits();
  const resGet = await worker.fetch(new Request("https://terfens.me/api/terfens-ai", { method: "GET" }), {});
  assert.equal(resGet.status, 405);

  const resOrigin = await worker.fetch(
    new Request("https://terfens.me/api/terfens-ai", {
      method: "POST",
      headers: { Origin: "https://evil.example" },
      body: JSON.stringify({ question: "Hallo" })
    }),
    { GEMINI_API_KEY: "test" }
  );
  assert.equal(resOrigin.status, 403);

  const resNoKey = await worker.fetch(
    new Request("https://terfens.me/api/terfens-ai", {
      method: "POST",
      headers: { Origin: "https://terfens.me", "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Hallo" })
    }),
    {}
  );
  assert.equal(resNoKey.status, 503);
});

test("forwards grounded question to Gemini and returns answer cleanly", async () => {
  resetRateLimits();
  const origFetch = globalThis.fetch;
  let capturedBody = null;
  globalThis.fetch = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: "Terfens liegt im Bezirk Schwaz auf 591 m ü. A." }] } }]
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const res = await worker.fetch(
      new Request("https://terfens.me/api/terfens-ai", {
        method: "POST",
        headers: { Origin: "https://terfens.me", "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
        body: JSON.stringify({ question: "Wo liegt Terfens?", context: "Heute ist 26.12.2026" })
      }),
      { GEMINI_API_KEY: "dummy-key" }
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.ok(data.answer.includes("Schwaz"));
    assert.ok(capturedBody.contents[0].parts[0].text.includes("26.12.2026"));
  } finally {
    globalThis.fetch = origFetch;
  }
});
