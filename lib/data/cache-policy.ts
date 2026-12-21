/**
 * Cache policy for the live upstream adapter.
 *
 * The catalogue is ten upstream pages of sixty records. Pulling those on every
 * instance every few minutes is the single most expensive thing the live mode
 * does, and none of that data changes by the minute. So the numbers live here,
 * in one place, and `lib/data/live.ts` only applies them:
 *
 *   1. platform data cache — `revalidate` serves the stored copy and refreshes
 *      it in the background, so the origin sees roughly one catalogue pull a
 *      day no matter how many serverless instances answer traffic;
 *   2. in-process cache — while warm, a request touches no network at all.
 *
 * Both layers can be dropped by the admin refresh button, which is the only
 * thing that should force an immediate re-pull.
 */

/** Tag attached to every catalogue page read, so admin refresh can purge them. */
export const CATALOG_TAG = "upstream-catalog";

/** Tag attached to every detail read (`/api/t/[id]`). */
export const DETAIL_TAG = "upstream-detail";

/** Tag attached to source-page reads that look for per-slot timing. */
export const SOURCE_TIMING_TAG = "upstream-source-timing";

/** How long the platform may serve a stored catalogue page before refreshing it. */
export const CATALOG_REVALIDATE_S = 24 * 60 * 60;

/** Detail payloads drift slowly — an hour of staleness is plenty. */
export const DETAIL_REVALIDATE_S = 60 * 60;

/**
 * A template page is only read once per record to look for a structure block.
 * The answer changes no faster than the catalogue itself, so it shares the daily
 * window — and a page that publishes nothing is not re-read on every view.
 */
export const SOURCE_TIMING_REVALIDATE_S = 24 * 60 * 60;

/** In-process catalogue cache. Network traffic only happens when this lapses. */
export const CATALOG_MEMORY_TTL_MS = 30 * 60 * 1000;

/** In-process detail cache. */
export const DETAIL_MEMORY_TTL_MS = 30 * 60 * 1000;

/** Detail cache ceiling; a long-lived instance must not grow without bound. */
export const DETAIL_MEMORY_LIMIT = 500;

/**
 * Is a cache entry still usable?
 *
 * A missing timestamp, a zero/negative TTL or a timestamp in the future (clock
 * skew between instances) all count as "not fresh": the caller re-reads rather
 * than serving something it cannot date.
 */
export function isFresh(at: number, ttlMs: number, now: number = Date.now()): boolean {
  if (!Number.isFinite(at) || !Number.isFinite(ttlMs) || !Number.isFinite(now)) return false;
  if (ttlMs <= 0) return false;
  const age = now - at;
  return age >= 0 && age < ttlMs;
}

/** Age of an entry in milliseconds, or `null` when it cannot be dated. */
export function ageOf(at: number, now: number = Date.now()): number | null {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return null;
  const age = now - at;
  return age >= 0 ? age : null;
}
