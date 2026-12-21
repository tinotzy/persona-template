#!/usr/bin/env node
/**
 * Checks for the detail-enrichment layer (lib/data/enrich.ts).
 * Run with: node --experimental-strip-types scripts/check-enrich.mjs
 */
import assert from "node:assert/strict";

const { needsDetail, selectEnrichTargets, applyDetail, enrichTemplates, mapWithConcurrency, ENRICH_LIMIT } =
  await import("../lib/data/enrich.ts");
const { normalizeTemplate } = await import("../lib/data/normalize.ts");
const { createDetailCache } = await import("../lib/data/detail-cache.ts");

let checks = 0;
const ok = (name, fn) => {
  fn();
  checks += 1;
  console.log(`  ok  ${name}`);
};

const UPSTREAM = "https://templateviral.web.id";

const row = (id, overrides = {}) =>
  normalizeTemplate(
    {
      id,
      title: `Template ${id}`,
      app: "alight-motion",
      ratio: "9:16",
      width: 720,
      height: 1280,
      duration_s: 15,
      slots: 3,
      preview: true,
      ...overrides,
    },
    { upstream: UPSTREAM, order: Number(id) },
  );

const detail = (id, overrides = {}) => ({
  id,
  title: `Template ${id}`,
  app: "alight-motion",
  ratio: "9:16",
  width: 720,
  height: 1280,
  duration_s: 15,
  slots: 3,
  preview: true,
  tiktokUsername: `creator${id}`,
  author: `Creator ${id}`,
  related: [{ id: "9001" }, { id: "9002" }],
  songs: [{ title: "Lagu", artist: "Artis" }],
  ...overrides,
});

ok("a plain catalog row needs a detail read", () => {
  const template = row("1");
  assert.equal(template.creatorHandle, null);
  assert.equal(template.relatedIds.length, 0);
  assert.equal(needsDetail(template), true);
});

ok("rows that already carry detail data are skipped", () => {
  assert.equal(needsDetail(row("1", { tiktokUsername: "someone" })), false);
  assert.equal(needsDetail(row("1", { related: [{ id: "9" }] })), false);
  assert.equal(needsDetail(row("1", { author: "Seann" })), false);
});

ok("relation-only and hidden rows are never enriched", () => {
  const relationOnly = normalizeTemplate(detail("1"), {
    upstream: UPSTREAM,
    order: 0,
    relationOnly: true,
  });
  assert.equal(relationOnly.relationOnly, true);
  assert.equal(needsDetail(relationOnly), false);

  const hidden = { ...row("2"), hidden: true };
  assert.equal(needsDetail(hidden), false);
});

ok("selection keeps render order, de-duplicates and respects the cap", () => {
  const templates = [row("1"), row("2"), row("1"), row("3"), row("4", { tiktokUsername: "known" })];
  const picked = selectEnrichTargets(templates, 2);
  assert.deepEqual(picked.map((item) => item.id), ["1", "2"]);

  const many = Array.from({ length: ENRICH_LIMIT + 10 }, (_, index) => row(String(index + 1)));
  assert.equal(selectEnrichTargets(many).length, ENRICH_LIMIT);
});

ok("detail data lands on the row without losing catalog identity", () => {
  const base = { ...row("7"), featured: true, order: 42 };
  const merged = applyDetail(base, detail("7"), UPSTREAM);
  assert.equal(merged.id, "7");
  assert.equal(merged.order, 42, "catalog order wins");
  assert.equal(merged.featured, true, "editorial flag survives");
  assert.equal(merged.creatorHandle, "creator7");
  assert.equal(merged.creatorName, "Creator 7");
  assert.deepEqual(merged.relatedIds, ["9001", "9002"]);
  assert.equal(merged.songs.length, 1);
  assert.equal(merged.detailSynced, true);
});

ok("a failed or empty detail never invents data", () => {
  const base = row("8");
  assert.equal(applyDetail(base, null, UPSTREAM), base, "null detail returns the same object");

  const empty = applyDetail(base, { id: "8" }, UPSTREAM);
  assert.equal(empty.creatorHandle, null);
  assert.equal(empty.creatorName, null);
  assert.deepEqual(empty.relatedIds, []);
  assert.equal(empty.ratio, base.ratio, "catalog ratio survives");
  assert.equal(empty.durationS, base.durationS);
});

ok("catalog relations survive a detail that publishes none", () => {
  const base = row("9", { related: [{ id: "555" }] });
  const merged = applyDetail(base, { id: "9", title: "Template 9" }, UPSTREAM);
  assert.deepEqual(merged.relatedIds, ["555"]);
});

ok("mapWithConcurrency preserves order and honours the cap", async () => {
  let active = 0;
  let peak = 0;
  const items = Array.from({ length: 20 }, (_, index) => index);
  const out = await mapWithConcurrency(items, 4, async (item) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 2));
    active -= 1;
    return item * 2;
  });
  assert.deepEqual(out, items.map((item) => item * 2));
  assert.ok(peak <= 4, `peak concurrency ${peak}`);
  assert.equal(active, 0);
  assert.deepEqual(await mapWithConcurrency([], 4, async () => 1), []);
});

ok("enrichTemplates fills the rows it rendered and leaves the rest alone", async () => {
  const templates = [row("1"), row("2"), row("3", { tiktokUsername: "already" })];
  const requested = [];
  const out = await enrichTemplates(templates, {
    upstream: UPSTREAM,
    concurrency: 2,
    load: async (id) => {
      requested.push(id);
      return id === "2" ? null : detail(id);
    },
  });

  assert.deepEqual(requested.sort(), ["1", "2"], "rows with data are not re-read");
  assert.equal(out[0].creatorHandle, "creator1");
  assert.equal(out[1], templates[1], "a failed read keeps the original row object");
  assert.equal(out[2], templates[2]);
  assert.deepEqual(out.map((item) => item.id), ["1", "2", "3"], "order preserved");
});

ok("enrichTemplates swallows loader failures", async () => {
  const templates = [row("1")];
  const out = await enrichTemplates(templates, {
    upstream: UPSTREAM,
    load: async () => {
      throw new Error("network down");
    },
  });
  assert.equal(out[0], templates[0]);
});

ok("detail payloads are remembered for a while, then forgotten", () => {
  let clock = 1_000_000;
  const cache = createDetailCache({ ttlMs: 1000, max: 3, now: () => clock });

  assert.equal(cache.peek("166"), null, "nothing is known at the start");
  cache.set("166", { id: "166", tiktokUsername: "prstsean" });
  assert.equal(cache.peek("166").tiktokUsername, "prstsean");
  assert.equal(cache.has("166"), true);
  assert.equal(cache.size(), 1);

  // peek() never extends the window: after the TTL the payload is gone.
  clock += 999;
  assert.equal(cache.has("166"), true);
  clock += 2;
  assert.equal(cache.peek("166"), null);
  assert.equal(cache.has("166"), false);
  assert.equal(cache.size(), 0);

  // A failed read is not a fact: null/undefined are never remembered.
  cache.set("38", null);
  cache.set("38", undefined);
  assert.equal(cache.size(), 0);

  // Ids are normalised to strings, because one comes from a URL and one from JSON.
  cache.set(9124, { id: "9124" });
  assert.deepEqual(cache.peek("9124"), { id: "9124" });

});

ok("the detail cache is bounded and forgets the oldest row first", () => {
  let clock = 5_000_000;
  const cache = createDetailCache({ ttlMs: 10_000, max: 2, now: () => clock });

  cache.set("a", { id: "a" });
  clock += 1;
  cache.set("b", { id: "b" });
  clock += 1;
  cache.set("c", { id: "c" });

  // Cap is 2, so the oldest (a) had to go; the newest two survive in order.
  assert.equal(cache.size(), 2);
  assert.equal(cache.has("a"), false);
  assert.equal(cache.has("b"), true);
  assert.equal(cache.has("c"), true);

  // Re-setting an entry refreshes its age, so it is no longer the oldest.
  clock += 1;
  cache.set("b", { id: "b", refreshed: true });
  clock += 1;
  cache.set("d", { id: "d" });
  assert.equal(cache.has("b"), true, "a refreshed entry is not the oldest any more");
  assert.equal(cache.has("c"), false);
  assert.equal(cache.peek("b").refreshed, true);

  // size() reports live entries only, and clear() empties everything.
  clock += 20_000;
  assert.equal(cache.size(), 0);
  cache.set("x", { id: "x" });
  assert.equal(cache.size(), 1);
  cache.clear();
  assert.equal(cache.size(), 0);
  assert.equal(cache.peek("x"), null);

});

ok("a rebuilt catalog keeps the detail rows it already read", () => {
  // This is the behaviour that raises coverage: the same cache instance is consulted
  // while the dataset is rebuilt every few minutes.
  let clock = 9_000_000;
  const cache = createDetailCache({ ttlMs: 60_000, max: 10, now: () => clock });
  cache.set("166", { id: "166", tiktokUsername: "prstsean", related: [{ id: "9124" }] });

  const catalogueRow = normalizeTemplate(
    { id: "166", title: "JJ AM 3 FOTO KECE", app: "capcut", slots: 3 },
    { upstream: UPSTREAM, order: 0, relationOnly: false },
  );
  assert.equal(needsDetail(catalogueRow), true, "the catalog row alone has no detail");

  // Rebuild #2: the remembered payload is merged without a request.
  const merged = applyDetail(catalogueRow, cache.peek("166"), UPSTREAM);
  assert.equal(merged.detailSynced, true);
  assert.equal(merged.creatorHandle, "prstsean");
  assert.equal(needsDetail(merged), false, "so the next render enriches a different row");
  assert.deepEqual(selectEnrichTargets([merged]), []);

  // Once the payload expires, the row is a candidate again — the cache is a memory,
  // not a source of truth.
  clock += 61_000;
  assert.equal(cache.peek("166"), null);

});

console.log(`\n${checks} groups passed`);
