#!/usr/bin/env node
/**
 * check-cache.mjs — the live catalogue cache policy.
 *
 * The point of these assertions is economic, not cosmetic: the catalogue is ten
 * upstream pages, and the whole reason the policy exists is to stop every
 * serverless instance from pulling all ten every few minutes. So the numbers are
 * pinned here, `isFresh` is proven to fail closed on undateable entries, and the
 * live adapter is checked to actually use the policy instead of hard-coding its
 * own TTLs again.
 *
 * Everything prints to stderr, like the other check scripts.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ageOf,
  CATALOG_MEMORY_TTL_MS,
  CATALOG_REVALIDATE_S,
  CATALOG_TAG,
  DETAIL_MEMORY_LIMIT,
  DETAIL_MEMORY_TTL_MS,
  DETAIL_REVALIDATE_S,
  DETAIL_TAG,
  SOURCE_TIMING_REVALIDATE_S,
  SOURCE_TIMING_TAG,
  isFresh,
} from "../lib/data/cache-policy.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const read = (relative) => readFileSync(join(root, relative), "utf8");

let passed = 0;
const ok = (label) => {
  passed += 1;
  console.error(`  ok  ${label}`);
};

/* ------------------------------------------------------- 1. the platform layer */

{
  assert.equal(CATALOG_TAG, "upstream-catalog");
  assert.equal(DETAIL_TAG, "upstream-detail");
  assert.equal(SOURCE_TIMING_TAG, "upstream-source-timing");
  assert.equal(
    new Set([CATALOG_TAG, DETAIL_TAG, SOURCE_TIMING_TAG]).size,
    3,
    "each cached surface needs its own purge tag",
  );
  assert.equal(SOURCE_TIMING_REVALIDATE_S, 86_400, "a template page is read once a day");
  assert.notEqual(CATALOG_TAG, DETAIL_TAG);

  // A day, not a few minutes: the origin should see one pull per day per region.
  assert.equal(CATALOG_REVALIDATE_S, 86_400);
  assert.ok(CATALOG_REVALIDATE_S >= 60 * 60, "catalogue revalidate must be at least an hour");
  assert.ok(DETAIL_REVALIDATE_S >= 60 * 60, "details must not revalidate faster than hourly");
  assert.ok(
    CATALOG_REVALIDATE_S >= DETAIL_REVALIDATE_S,
    "the catalogue must not refresh faster than the details it feeds",
  );
  ok("platform revalidate windows are daily for the catalogue and hourly for details");
}

/* ----------------------------------------------------- 2. the in-process layer */

{
  assert.equal(CATALOG_MEMORY_TTL_MS, 30 * 60 * 1000);
  assert.equal(DETAIL_MEMORY_TTL_MS, 30 * 60 * 1000);
  assert.ok(CATALOG_MEMORY_TTL_MS <= CATALOG_REVALIDATE_S * 1000);
  assert.ok(DETAIL_MEMORY_TTL_MS <= DETAIL_REVALIDATE_S * 1000);
  assert.equal(DETAIL_MEMORY_LIMIT, 500);
  assert.ok(DETAIL_MEMORY_LIMIT > 0);

  // What the old policy cost: ten pages per instance per five minutes.
  const oldPullsPerDay = (24 * 60) / 5;
  assert.equal(oldPullsPerDay, 288);
  assert.ok(
    CATALOG_REVALIDATE_S / 60 > oldPullsPerDay,
    "the new window must be far longer than the old five-minute one",
  );
  ok("in-process TTLs sit inside the platform window and stay bounded");
}

/* ---------------------------------------------------------- 3. fail-closed age */

{
  const ttl = 1000;
  assert.equal(isFresh(0, ttl, 0), true);
  assert.equal(isFresh(0, ttl, 999), true);
  assert.equal(isFresh(0, ttl, 1000), false, "an entry at exactly the TTL is stale");

  assert.equal(isFresh(Number.NaN, ttl, 0), false);
  assert.equal(isFresh(0, 0, 0), false, "a zero TTL must never look fresh");
  assert.equal(isFresh(0, -5, 0), false);
  assert.equal(isFresh(0, ttl, Number.NaN), false);

  // Clock skew: an entry stamped in the future cannot be dated, so it is not served.
  assert.equal(isFresh(5000, ttl, 1000), false, "future timestamps are not fresh");
  ok("isFresh fails closed on missing, zero-TTL and future-dated entries");

  assert.equal(ageOf(0, 250), 250);
  assert.equal(ageOf(500, 100), null, "a future stamp has no age");
  assert.equal(ageOf(Number.NaN, 100), null);
  ok("ageOf reports null instead of a negative age");
}

/* --------------------------------------------------- 4. the adapter uses it */

{
  const live = read("lib/data/live.ts");

  assert.ok(live.includes('from "@/lib/data/cache-policy"'), "live.ts must import the policy");
  assert.ok(live.includes("isFresh(catalogCache.at, CATALOG_MEMORY_TTL_MS)"));
  assert.ok(live.includes("isFresh(cached.at, DETAIL_MEMORY_TTL_MS)"));

  // The old TTL and the uncached fetch must both be gone.
  assert.ok(!/CACHE_TTL_MS/.test(live), "the old five-minute constant must be gone");
  assert.ok(!live.includes('cache: "no-store"'), "no-store would bypass the platform data cache");
  assert.ok(live.includes("next: {"), "requests must opt into the platform data cache");
  assert.ok(live.includes("revalidate: options.revalidate ?? DETAIL_REVALIDATE_S"));
  assert.ok(live.includes("tags: options.tag ? [options.tag] : []"));

  // Catalogue pages carry the catalogue window + tag; details carry their own.
  assert.ok(live.includes("revalidate: CATALOG_REVALIDATE_S, tag: CATALOG_TAG"));
  assert.ok(live.includes("revalidate: DETAIL_REVALIDATE_S,"));
  assert.ok(live.includes("tag: DETAIL_TAG"));
  assert.ok(live.includes("revalidate: SOURCE_TIMING_REVALIDATE_S"));
  assert.ok(live.includes("tag: SOURCE_TIMING_TAG"), "page reads must be purgeable too");
  assert.ok(live.includes("export async function fetchSourceTiming("));
  assert.ok(live.includes("findSlotTimings(html"), "the page reader must stay a pure parse");

  // Every catalogue page read — first page, the parallel burst, the cursor loop —
  // must go through the cached options, or one of them still hammers the origin.
  const catalogueReads = live.match(/requestJson<CatalogPage>\(/g) ?? [];
  assert.equal(catalogueReads.length, 3, "expected three catalogue read sites");
  const bare = live.match(/requestJson<CatalogPage>\(pageUrl\([^)]*\)\)/g) ?? [];
  assert.equal(bare.length, 0, "a catalogue read must never run without cached options");
  const withOptions = live.match(/catalogOptions\)/g) ?? [];
  assert.equal(withOptions.length, 3, "every catalogue read must pass catalogOptions");

  // Bounded detail cache.
  assert.ok(live.includes("function rememberDetail("));
  assert.ok(live.includes("while (detailCache.size > DETAIL_MEMORY_LIMIT)"));
  ok("the live adapter applies the policy at every read site and keeps details bounded");
}

/* ------------------------------------------- 5. admin refresh purges everything */

{
  const route = read("app/api/admin/refresh/route.ts");
  assert.ok(route.includes("revalidateTag(CATALOG_TAG)"));
  assert.ok(route.includes("revalidateTag(DETAIL_TAG)"));
  assert.ok(route.includes("revalidateTag(SOURCE_TIMING_TAG)"));
  assert.ok(route.includes("clearLiveCache()"));
  assert.ok(route.includes("invalidateDataset()"));
  ok("admin refresh drops the in-process caches and all three data-cache tags");
}

/* ------------------------------------------- 6. pages stay dynamic, by design */

{
  for (const page of ["app/page.tsx", "app/t/[id]/page.tsx", "app/explore/page.tsx"]) {
    assert.ok(
      read(page).includes('export const dynamic = "force-dynamic"'),
      `${page} must stay dynamic — the data cache is a fetch layer, not a page cache`,
    );
  }
  ok("data-bearing pages opt out of the full route cache");
}

console.error(`\n${passed} groups passed`);
