import "server-only";

import { SITE } from "@/lib/site";
import type { RawRecord } from "@/lib/data/types";

/**
 * Live upstream adapter.
 *
 * PERSONA_DATA_SOURCE=live proxies the public template index at request time.
 * It only ever reads documented public endpoints, keeps a small in-memory cache
 * to avoid hammering the origin, and fails loudly so the caller can fall back
 * to the bundled snapshot instead of serving an invented catalog.
 */

const UPSTREAM = SITE.upstream;
const PAGE_SIZE = 60;
const MAX_PAGES = 12;
const CACHE_TTL_MS = 5 * 60 * 1000;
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

async function requestJson<T>(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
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

export async function fetchLiveCatalog(): Promise<{ items: RawRecord[]; total: number | null }> {
  if (catalogCache && Date.now() - catalogCache.at < CACHE_TTL_MS) {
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

  const first = await requestJson<CatalogPage>(pageUrl(0));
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
        requestJson<CatalogPage>(pageUrl(offset)).catch(() => null),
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
      const data = await requestJson<CatalogPage>(pageUrl(offset)).catch(() => null);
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
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  try {
    const data = await requestJson<RawRecord>(
      `${UPSTREAM}/api/t/${encodeURIComponent(id)}`,
      options.timeoutMs,
    );
    if (!data || typeof data !== "object") return null;
    detailCache.set(id, { value: data, at: Date.now() });
    return data;
  } catch {
    return null;
  }
}

export function clearLiveCache(): void {
  catalogCache = null;
  detailCache.clear();
}
