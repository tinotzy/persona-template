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

async function requestJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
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
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = `${UPSTREAM}/api/templates?kind=all&limit=${PAGE_SIZE}&offset=${offset}`;
    const data = await requestJson<CatalogPage>(url);
    const batch = Array.isArray(data.items) ? data.items : [];
    if (typeof data.counts?.all === "number") total = data.counts.all;

    for (const record of batch) {
      const id = record && (typeof record.id === "string" || typeof record.id === "number") ? String(record.id) : null;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push(record);
    }

    const next = data.next;
    if (!batch.length || next === null || next === undefined) break;
    const nextOffset = Number(next);
    if (!Number.isFinite(nextOffset) || nextOffset <= offset) break;
    offset = nextOffset;
  }

  if (items.length === 0) throw new Error("upstream returned an empty catalog");

  const value = { items, total };
  catalogCache = { value, at: Date.now() };
  return value;
}

export async function fetchLiveDetail(id: string): Promise<RawRecord | null> {
  const cached = detailCache.get(id);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  try {
    const data = await requestJson<RawRecord>(`${UPSTREAM}/api/t/${encodeURIComponent(id)}`);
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
