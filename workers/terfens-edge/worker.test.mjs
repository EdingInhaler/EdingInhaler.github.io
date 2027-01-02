import test from "node:test";
import assert from "node:assert/strict";
import { cleanSearchQuery, createEdgeHandler, detectWikiAspect, extractWikiSection, filterRelevantWikiHits } from "./worker.js";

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
  assert.ok(guessr.headers.get("Content-Security-Policy")?.includes("https://schach.terfens.me"));

  const gta = await handler(new Request("https://terfens.me/gta.html"));
  assert.ok(gta.headers.get("Content-Security-Policy")?.includes("https://tile.openstreetmap.org"));
  assert.ok(gta.headers.get("Content-Security-Policy")?.includes("https://mapsneu.wien.gv.at"));
  assert.ok(gta.headers.get("Content-Security-Policy")?.includes("https://server.arcgisonline.com"));
  assert.ok(gta.headers.get("Content-Security-Policy")?.includes("connect-src 'self' https://schach.terfens.me"));

  const zeitreise = await handler(new Request("https://terfens.me/zeitreise.html"));
  assert.ok(zeitreise.headers.get("Content-Security-Policy")?.includes("https://tile.openstreetmap.org"));
  assert.ok(zeitreise.headers.get("Content-Security-Policy")?.includes("connect-src 'self' https://schach.terfens.me"));

  const quiz = await handler(new Request("https://terfens.me/quiz.html"));
  assert.ok(quiz.headers.get("Content-Security-Policy")?.includes("connect-src 'self' https://schach.terfens.me"));
  assert.ok(quiz.headers.get("Content-Security-Policy")?.includes("frame-src 'none'"));

  const wort = await handler(new Request("https://terfens.me/wort.html"));
  assert.ok(wort.headers.get("Content-Security-Policy")?.includes("connect-src 'self' https://schach.terfens.me"));
  assert.ok(wort.headers.get("Content-Security-Policy")?.includes("frame-src 'none'"));

  const events = await handler(new Request("https://terfens.me/events.html"));
  assert.ok(events.headers.get("Content-Security-Policy")?.includes("connect-src 'self' https://schach.terfens.me"));

  const ki = await handler(new Request("https://terfens.me/ki.html"));
  assert.ok(ki.headers.get("Content-Security-Policy")?.includes("https://schach.terfens.me"));

  const ausfluege = await handler(new Request("https://terfens.me/ausfluege.html"));
  assert.ok(ausfluege.headers.get("Content-Security-Policy")?.includes("https://tile.openstreetmap.org"));
  assert.ok(ausfluege.headers.get("Content-Security-Policy")?.includes("https://schach.terfens.me"));

  const ortsteile = await handler(new Request("https://terfens.me/ortsteile.html"));
  assert.ok(ortsteile.headers.get("Content-Security-Policy")?.includes("https://schach.terfens.me"));

  const admin = await handler(new Request("https://terfens.me/admin.html"));
  assert.equal(admin.headers.get("Cache-Control"), "private, no-store");
  assert.equal(admin.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.ok(!admin.headers.get("Content-Security-Policy")?.includes("tile.openstreetmap.org"));

  const adminJs = await handler(new Request("https://terfens.me/admin.js"));
  assert.equal(adminJs.headers.get("Cache-Control"), "private, no-store");
  assert.equal(adminJs.headers.get("X-Robots-Tag"), "noindex, nofollow");

  const adminCss = await handler(new Request("https://terfens.me/admin.css"));
  assert.equal(adminCss.headers.get("Cache-Control"), "private, no-store");
  assert.equal(adminCss.headers.get("X-Robots-Tag"), "noindex, nofollow");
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

test("/api/web-search?type=weather normalizes Open-Meteo and caches for 5 min", async () => {
  let now = 2_000_000;
  let calls = 0;
  const handler = createEdgeHandler({
    nowFn: () => now,
    fetchFn: async (url) => {
      calls += 1;
      assert.ok(String(url).includes("api.open-meteo.com"));
      return new Response(
        JSON.stringify({
          current: { temperature_2m: 4.8, apparent_temperature: 2.7, weather_code: 45, wind_speed_10m: 4.8 },
          hourly: {
            time: ["2026-12-26T13:00", "2026-12-26T14:00", "2026-12-26T15:00", "2026-12-26T16:00"],
            temperature_2m: [4.8, 5.1, 4.3, 2.9],
            precipitation_probability: [10, 15, 25, 40],
            weather_code: [45, 3, 61, 61]
          },
          daily: {
            time: ["2026-12-26", "2026-12-27", "2026-12-28"],
            weather_code: [45, 3, 0],
            temperature_2m_max: [6, 5, 4],
            temperature_2m_min: [-1, -2, -4],
            precipitation_probability_max: [10, 20, 0],
            sunrise: ["2026-12-26T07:58"],
            sunset: ["2026-12-26T16:28"]
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  });

  const r1 = await handler(new Request("https://terfens.me/api/web-search?type=weather"));
  assert.equal(r1.status, 200);
  const d1 = await r1.json();
  assert.equal(d1.ok, true);
  assert.equal(d1.source, "Open-Meteo");
  assert.equal(d1.weather.current.temperature, 4.8);
  assert.equal(d1.weather.today.sunrise, "2026-12-26T07:58");
  assert.equal(d1.weather.forecast.length, 3);
  assert.equal(d1.weather.hourly.length, 4);
  assert.equal(d1.weather.hourly[0].hour, "13:00");
  assert.equal(d1.weather.hourly[3].precipitationProbability, 40);
  assert.equal(d1.weather.hourly[3].weatherCode, 61);
  assert.equal(calls, 1);

  now += 60_000;
  const r2 = await handler(new Request("https://terfens.me/api/web-search?type=weather"));
  assert.equal((await r2.json()).weather.current.temperature, 4.8);
  assert.equal(calls, 1);
});

test("/api/web-search?q= queries German Wikipedia, falls back to DuckDuckGo, and validates q", async () => {
  const handlerWiki = createEdgeHandler({
    fetchFn: async (url) => {
      const s = String(url);
      if (s.includes("w/api.php")) {
        assert.ok(s.includes("Kellerjoch"));
        return new Response(
          JSON.stringify({
            query: { search: [{ title: "Kellerjoch" }, { title: "Schwaz" }] }
          }),
          { status: 200 }
        );
      }
      if (s.includes("rest_v1/page/summary/Kellerjoch")) {
        return new Response(
          JSON.stringify({
            title: "Kellerjoch",
            extract: "Das Kellerjoch ist ein 2344 m hoher Berg der Tuxer Alpen.",
            content_urls: { desktop: { page: "https://de.wikipedia.org/wiki/Kellerjoch" } }
          }),
          { status: 200 }
        );
      }
      return new Response("not found", { status: 404 });
    }
  });

  const bad = await handlerWiki(new Request("https://terfens.me/api/web-search?q=a"));
  assert.equal(bad.status, 400);

  const okRes = await handlerWiki(new Request("https://terfens.me/api/web-search?q=Wie+hoch+ist+das+Kellerjoch%3F"));
  assert.equal(okRes.status, 200);
  const okData = await okRes.json();
  assert.equal(okData.ok, true);
  assert.equal(okData.found, true);
  assert.equal(okData.source, "Wikipedia (DE)");
  assert.equal(okData.title, "Kellerjoch");
  assert.ok(okData.extract.includes("2344"));
  assert.equal(okData.url, "https://de.wikipedia.org/wiki/Kellerjoch");
  assert.deepEqual(okData.related, ["Schwaz"]);

  const handlerDdg = createEdgeHandler({
    fetchFn: async (url) => {
      const s = String(url);
      if (s.includes("de.wikipedia.org")) {
        return new Response(JSON.stringify({ query: { search: [] } }), { status: 200 });
      }
      if (s.includes("api.duckduckgo.com")) {
        return new Response(
          JSON.stringify({
            Heading: "Tiroler Inntal",
            AbstractText: "Das Inntal ist ein Alpental in Österreich.",
            AbstractURL: "https://de.wikipedia.org/wiki/Inntal"
          }),
          { status: 200 }
        );
      }
      return new Response("not found", { status: 404 });
    }
  });

  const ddgRes = await handlerDdg(new Request("https://terfens.me/api/web-search?q=Inntal"));
  const ddgData = await ddgRes.json();
  assert.equal(ddgData.found, true);
  assert.equal(ddgData.source, "DuckDuckGo");
  assert.ok(ddgData.extract.includes("Alpental"));
});

test("/api/web-search filters out unrelated fuzzy Wikipedia hits for Terfens queries", async () => {
  const handlerFuzzy = createEdgeHandler({
    fetchFn: async (url) => {
      const s = String(url);
      if (s.includes("w/api.php")) {
        return new Response(
          JSON.stringify({
            query: {
              search: [
                {
                  title: "Alice Schwarzer",
                  snippet: "Mine Wenzel: <span class=\"searchmatch\">TERFs</span> Falsche Freundinnen"
                }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (s.includes("api.duckduckgo.com")) {
        return new Response(JSON.stringify({ AbstractText: "", RelatedTopics: [] }), { status: 200 });
      }
      return new Response("unexpected summary call", { status: 500 });
    }
  });

  const res = await handlerFuzzy(
    new Request("https://terfens.me/api/web-search?q=ber%C3%BChmteste+Person+in+Terfens")
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.found, false);
});

test("detectWikiAspect, extractWikiSection, and /api/web-search return matching section or fall back to summary", async () => {
  const aspect = detectWikiAspect("Geschichte von Schwaz");
  assert.ok(aspect);
  assert.equal(aspect.id, "geschichte");
  assert.equal(aspect.searchQuery, "Schwaz");

  const sampleExtract = [
    "Schwaz ist eine Bezirkshauptstadt in Tirol.",
    "",
    "== Geografie ==",
    "Die Stadt liegt im mittleren Unterinntal am Fuß des Kellerjochs.",
    "",
    "== Geschichte ==",
    "Der Raum um Schwaz war bereits in der Jungsteinzeit besiedelt. Die Örtlichkeit wurde 930 erstmals urkundlich erwähnt und im 15. Jahrhundert durch den Silberbergbau bekannt.",
    "",
    "== Kultur ==",
    "Sehenswert sind Burg Freundsberg und die Pfarrkirche."
  ].join("\n");

  const sec = extractWikiSection(sampleExtract, aspect.headingRe);
  assert.ok(sec);
  assert.equal(sec.sectionTitle, "Geschichte");
  assert.ok(sec.text.includes("930 erstmals"));

  const handlerSection = createEdgeHandler({
    fetchFn: async (url) => {
      const s = String(url);
      if (s.includes("list=search")) {
        return new Response(JSON.stringify({ query: { search: [{ title: "Schwaz" }, { title: "Tirol" }] } }), { status: 200 });
      }
      if (s.includes("prop=extracts")) {
        return new Response(
          JSON.stringify({
            query: {
              pages: {
                123: { title: "Schwaz", extract: sampleExtract }
              }
            }
          }),
          { status: 200 }
        );
      }
      if (s.includes("rest_v1/page/summary")) {
        return new Response(
          JSON.stringify({ title: "Schwaz", extract: "Kurzfassung Schwaz." }),
          { status: 200 }
        );
      }
      return new Response("not found", { status: 404 });
    }
  });

  const secRes = await handlerSection(new Request("https://terfens.me/api/web-search?q=Geschichte+von+Schwaz"));
  assert.equal(secRes.status, 200);
  const secData = await secRes.json();
  assert.equal(secData.ok, true);
  assert.equal(secData.found, true);
  assert.equal(secData.sectionTitle, "Geschichte");
  assert.ok(secData.extract.includes("Silberbergbau"));
  assert.deepEqual(secData.related, ["Tirol"]);

  const fbRes = await handlerSection(new Request("https://terfens.me/api/web-search?q=Tourismus+in+Schwaz"));
  assert.equal(fbRes.status, 200);
  const fbData = await fbRes.json();
  assert.equal(fbData.ok, true);
  assert.equal(fbData.found, true);
  assert.equal(fbData.sectionTitle, undefined);
  assert.equal(fbData.extract, "Kurzfassung Schwaz.");
});

test("strips German umlaut aspects, returns 405 for non-GET /api/*, and protects /admin/ trailing slash", async () => {
  const pers = detectWikiAspect("Persönlichkeiten von Schwaz");
  assert.ok(pers);
  assert.equal(pers.id, "persoenlichkeiten");
  assert.equal(pers.searchQuery, "Schwaz");

  const mayor = detectWikiAspect("Bürgermeister über Schwaz");
  assert.ok(mayor);
  assert.equal(mayor.id, "politik");
  assert.equal(mayor.searchQuery, "Schwaz");

  const handler = createEdgeHandler({
    fetchFn: async () =>
      new Response("<!doctype html><html><body>Admin</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" }
      })
  });

  for (const endpoint of ["/api/status", "/api/geo", "/api/web-search"]) {
    const res = await handler(new Request(`https://terfens.me${endpoint}`, { method: "POST" }));
    assert.equal(res.status, 405, `expected 405 for POST ${endpoint}`);
    assert.equal(res.headers.get("Allow"), "GET");
  }

  const adminSlash = await handler(new Request("https://terfens.me/admin/"));
  assert.equal(adminSlash.headers.get("Cache-Control"), "private, no-store");
  assert.equal(adminSlash.headers.get("X-Robots-Tag"), "noindex, nofollow");
});

test("cleanSearchQuery strips German question wrappers and /api/web-search filters unrelated Wikipedia hits", async () => {
  assert.equal(cleanSearchQuery("Ist das BongCloudGambit gut?"), "BongCloudGambit");
  assert.equal(cleanSearchQuery("Wie gut ist das BongCloudGambit?"), "BongCloudGambit");
  assert.equal(cleanSearchQuery("Kannst du mir was über Schwaz sagen?"), "Schwaz");

  const handlerBong = createEdgeHandler({
    fetchFn: async (url) => {
      const s = String(url);
      if (s.includes("w/api.php")) {
        return new Response(
          JSON.stringify({
            query: {
              search: [
                {
                  title: "Bongcloud-Angriff",
                  snippet: "Der <span class=\"searchmatch\">Bongcloud</span>-Angriff ist eine unkonventionelle Schacheröffnung. Bongcloud <span class=\"searchmatch\">Gambit</span>"
                },
                {
                  title: "League of Legends World Championship",
                  snippet: "Vereinigte Staaten <span class=\"searchmatch\">Cloud</span> 9"
                },
                {
                  title: "Liste der Peel Sessions",
                  snippet: "Lance <span class=\"searchmatch\">Gambit</span> Trio"
                }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (s.includes("rest_v1/page/summary/Bongcloud-Angriff")) {
        return new Response(
          JSON.stringify({
            title: "Bongcloud-Angriff",
            extract: "Der Bongcloud-Angriff ist eine unkonventionelle Schacheröffnung.",
            content_urls: { desktop: { page: "https://de.wikipedia.org/wiki/Bongcloud-Angriff" } }
          }),
          { status: 200 }
        );
      }
      return new Response("not found", { status: 404 });
    }
  });

  const bongRes = await handlerBong(new Request("https://terfens.me/api/web-search?q=Ist+das+BongCloudGambit+gut%3F"));
  assert.equal(bongRes.status, 200);
  const bongData = await bongRes.json();
  assert.equal(bongData.ok, true);
  assert.equal(bongData.found, true);
  assert.equal(bongData.title, "Bongcloud-Angriff");
  assert.deepEqual(bongData.related, []);

  const filtered = filterRelevantWikiHits(
    [{ title: "Liste der Peel Sessions", snippet: "Lance Gambit Trio" }],
    "QuatschWort123",
    "Ist das QuatschWort123 gut"
  );
  assert.deepEqual(filtered, []);

  const handlerMiss = createEdgeHandler({
    fetchFn: async (url) => {
      const s = String(url);
      if (s.includes("w/api.php")) {
        return new Response(
          JSON.stringify({
            query: {
              search: [
                {
                  title: "Liste der Peel Sessions",
                  snippet: "Lance Gambit Trio"
                }
              ]
            }
          }),
          { status: 200 }
        );
      }
      if (s.includes("api.duckduckgo.com")) {
        return new Response(JSON.stringify({ AbstractText: "", RelatedTopics: [] }), { status: 200 });
      }
      return new Response("unexpected summary call", { status: 500 });
    }
  });

  const missRes = await handlerMiss(new Request("https://terfens.me/api/web-search?q=Ist+das+QuatschWort123+gut%3F"));
  assert.equal(missRes.status, 200);
  const missData = await missRes.json();
  assert.equal(missData.ok, true);
  assert.equal(missData.found, false);
});
