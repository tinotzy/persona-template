/**
 * Detail reads that survive a catalog rebuild.
 *
 * The catalog in live mode is rebuilt every few minutes, and detail enrichment only
 * touches the rows a page actually rendered (`ENRICH_LIMIT` per render). Without a
 * memory, every rebuild started from the same top rows: the first screenful got a
 * creator and related templates, and everything deeper stayed blank forever, because
 * the selection never moved past the rows it had already tried.
 *
 * This cache remembers the detail payloads that were read successfully, so
 *   - a row that has one is merged without a request, and
 *   - `needsDetail()` skips it, which lets the next render enrich the *next* rows.
 *
 * The effect is coverage that grows monotonically instead of resetting: each page view
 * fills a few more records, and the site never asks upstream for the same payload
 * twice in a row.
 *
 * Bounded on purpose: a fixed TTL, a hard entry cap with oldest-first eviction, and no
 * persistence — a frozen copy of the upstream would be a lie once the source changes.
 */

export interface DetailCacheOptions {
  /** How long a successful payload stays useful. */
  ttlMs?: number;
  /** Hard cap on remembered rows; the oldest entry is evicted first. */
  max?: number;
  /** Injectable clock, so the checks can travel through time. */
  now?: () => number;
}

export interface DetailCache<T> {
  /** The payload, or `null` when it is unknown or expired. Never extends the TTL. */
  peek(id: string): T | null;
  /** Remember a payload. Falsy values are ignored: a failed read is not a fact. */
  set(id: string, value: T | null | undefined): void;
  has(id: string): boolean;
  size(): number;
  clear(): void;
}

const DEFAULT_TTL_MS = 30 * 60 * 1000;
const DEFAULT_MAX = 600;

export function createDetailCache<T>(options: DetailCacheOptions = {}): DetailCache<T> {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const max = Math.max(1, options.max ?? DEFAULT_MAX);
  const now = options.now ?? (() => Date.now());

  /** Insertion order is age order: `Map` keeps it, so the first key is the oldest. */
  const entries = new Map<string, { value: T; at: number }>();

  const live = (at: number): boolean => now() - at < ttlMs;

  return {
    peek(id) {
      const entry = entries.get(String(id));
      if (!entry) return null;
      if (!live(entry.at)) {
        entries.delete(String(id));
        return null;
      }
      return entry.value;
    },
    set(id, value) {
      if (value === null || value === undefined) return;
      const key = String(id);
      entries.delete(key);
      entries.set(key, { value, at: now() });
      while (entries.size > max) {
        const oldest = entries.keys().next();
        if (oldest.done) break;
        entries.delete(oldest.value);
      }
    },
    has(id) {
      return this.peek(id) !== null;
    },
    size() {
      // Expired entries must not inflate the count the admin area reports.
      for (const [key, entry] of entries) {
        if (!live(entry.at)) entries.delete(key);
      }
      return entries.size;
    },
    clear() {
      entries.clear();
    },
  };
}
