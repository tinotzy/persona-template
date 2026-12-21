import "server-only";

import {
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
} from "@/lib/data/cache-policy";
import { findSlotTimings, type TimingEvidence } from "@/lib/data/source-timing";
import { SITE } from "@/lib/site";
import type { RawRecord } from "@/lib/data/types";

/**
 * Live upstream adapter.
 *
 * PERSONA_DATA_SOURCE=live proxies the public template index at request time.
 * It only ever reads documented public endpoints, and it caches in two layers:
 * the platform data cache (one upstream pull a day, refreshed in the background)
 * and an in-process cache (see `lib/data/cache-policy.ts`). A failed read stays a
 * failure, so the caller can fall back to the bundled snapshot instead of
 * serving an invented catalog.
 */

const UPSTREAM = SITE.upstream;
const PAGE_SIZE = 60;
const MAX_PAGES = 12;
const REQUEST_TIMEOUT_MS = 9000;

interface CatalogPage {
  items?: RawRecord[];
  next?: string | number | null;
  counts?: { all?: number };
}

interface CacheEntry<T> {
  value: T;
  at: number;
}

let catalogCache: CacheEntry<{ items: RawRecord[]; total: number | null }> | null = null;
const detailCache = new Map<string, CacheEntry<RawRecord>>();

interface RequestOptions {
  timeoutMs?: number;
  /** Seconds the platform data cache may serve this response before refreshing. */
  revalidate?: number;
  /** Tag that lets the admin refresh purge this response. */
  tag?: string;
}

async function requestJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      // The platform data cache holds the response and refreshes it in the
      // background, so ten catalogue pages cost ten origin reads a day rather
      // than ten every five minutes on every instance.
      next: {
        revalidate: options.revalidate ?? DETAIL_REVALIDATE_S,
        tags: options.tag ? [options.tag] : [],
      },
      headers: {
        accept: "application/json",
        "user-agent": `PersonaTemplate/1.0 (+${SITE.repo})`,
      },
    });
    if (!response.ok) {
      throw new Error(`upstream responded ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** Same options, but the body stays text — the timing reader parses HTML. */
async function requestText(url: string, options: RequestOptions = {}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      next: {
        revalidate: options.revalidate ?? DETAIL_REVALIDATE_S,
        tags: options.tag ? [options.tag] : [],
      },
      headers: {
        accept: "text/html,application/xhtml+xml",
        "user-agent": `PersonaTemplate/1.0 (+${SITE.repo})`,
      },
    });
    if (!response.ok) throw new Error(`upstream responded ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveCatalog(): Promise<{ items: RawRecord[]; total: number | null }> {
  if (catalogCache && isFresh(catalogCache.at, CATALOG_MEMORY_TTL_MS)) {
    return catalogCache.value;
  }

  const items: RawRecord[] = [];
  const seen = new Set<string>();
  let total: number | null = null;

  const collect = (batch: unknown) => {
    if (!Array.isArray(batch)) return 0;
    let added = 0;
    for (const record of batch as RawRecord[]) {
      const id =
        record && (typeof record.id === "string" || typeof record.id === "number")
          ? String(record.id)
          : null;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push(record);
      added += 1;
    }
    return added;
  };

  const pageUrl = (offset: number) =>
    `${UPSTREAM}/api/templates?kind=all&limit=${PAGE_SIZE}&offset=${offset}`;

  const catalogOptions = { revalidate: CATALOG_REVALIDATE_S, tag: CATALOG_TAG };
  const first = await requestJson<CatalogPage>(pageUrl(0), catalogOptions);
  const reported = first.counts?.all;
  // `counts.all` is only trusted when it actually describes more than the page
  // we already hold; a 0 or a missing field means "unknown", not "empty".
  if (typeof reported === "number" && reported > PAGE_SIZE) total = reported;
  collect(first.items);

  const ceiling = Math.min(
    (total ?? PAGE_SIZE * MAX_PAGES) + PAGE_SIZE,
    PAGE_SIZE * MAX_PAGES,
  );

  if (total !== null) {
    // `counts.all` already told us the size, so the remaining pages can be
    // fetched together instead of one cursor hop at a time.
    const offsets: number[] = [];
    for (let offset = PAGE_SIZE; offset < ceiling; offset += PAGE_SIZE) offsets.push(offset);

    const pages = await Promise.all(
      offsets.map((offset) =>
        requestJson<CatalogPage>(pageUrl(offset), catalogOptions).catch(() => null),
      ),
    );
    for (const page of pages) {
      if (!page) continue;
      collect(page.items);
    }
  } else {
    // No usable total: page by plain offset. The endpoint accepts `offset`
    // directly, so a missing or non-advancing `next` cursor (which some
    // upstream builds simply omit) must not truncate the catalog to one page.
    let offset = Number(first.next);
    if (!Number.isFinite(offset) || offset <= 0) offset = PAGE_SIZE;

    for (let page = 1; page < MAX_PAGES; page += 1) {
      const data = await requestJson<CatalogPage>(pageUrl(offset), catalogOptions).catch(() => null);
      if (!data) break;
      const added = collect(data.items);
      if (typeof data.counts?.all === "number" && data.counts.all > PAGE_SIZE) {
        total = data.counts.all;
      }
      if (!added) break;
      const next = Number(data.next);
      offset = Number.isFinite(next) && next > offset ? next : offset + PAGE_SIZE;
    }
  }

  if (items.length === 0) throw new Error("upstream returned an empty catalog");

  const value = { items, total };
  catalogCache = { value, at: Date.now() };
  return value;
}

export async function fetchLiveDetail(
  id: string,
  options: { timeoutMs?: number } = {},
): Promise<RawRecord | null> {
  const cached = detailCache.get(id);
  if (cached && isFresh(cached.at, DETAIL_MEMORY_TTL_MS)) return cached.value;

  try {
    const data = await requestJson<RawRecord>(`${UPSTREAM}/api/t/${encodeURIComponent(id)}`, {
      timeoutMs: options.timeoutMs,
      revalidate: DETAIL_REVALIDATE_S,
      tag: DETAIL_TAG,
    });
    if (!data || typeof data !== "object") return null;
    rememberDetail(id, data);
    return data;
  } catch {
    return null;
  }
}

/**
 * Read a template page once and look for the per-slot schedule it may embed.
 *
 * This is opportunistic on purpose: the catalog endpoints never publish timing,
 * so the only honest source is the page itself, and only when that page actually
 * carries a structure block. Anything else — a slow page, a blocked read, a page
 * with no structure — returns `null` and the workbench keeps its even tiling.
 */
export async function fetchSourceTiming(
  url: string,
  options: { slots: number | null; durationS: number | null; timeoutMs?: number },
): Promise<TimingEvidence | null> {
  if (!url || !options.slots || options.slots < 2) return null;
  try {
    const html = await requestText(url, {
      timeoutMs: options.timeoutMs ?? 4000,
      revalidate: SOURCE_TIMING_REVALIDATE_S,
      tag: SOURCE_TIMING_TAG,
    });
    return findSlotTimings(html, { slots: options.slots, durationS: options.durationS });
  } catch {
    return null;
  }
}

/**
 * Store a detail payload, keeping the map bounded. Re-inserting an id moves it to
 * the back of the queue so the oldest read — not a hot but old one — is evicted.
 */
function rememberDetail(id: string, value: RawRecord): void {
  detailCache.delete(id);
  detailCache.set(id, { value, at: Date.now() });
  while (detailCache.size > DETAIL_MEMORY_LIMIT) {
    const oldest = detailCache.keys().next();
    if (oldest.done) break;
    detailCache.delete(oldest.value);
  }
}

export function clearLiveCache(): void {
  catalogCache = null;
  detailCache.clear();
}
