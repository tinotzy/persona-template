/**
 * One step back for the destructive slot actions.
 *
 * Removing a slot's photo or clearing them all used to be final: the object URL was
 * revoked on the spot, so the file was gone and the visitor had to pick 15–27 photos
 * again. These helpers keep that recoverable without leaking blobs:
 *
 *   - `urlsToRevoke()` says exactly which object URLs may be freed after a restore
 *     point is dropped: only the ones that are no longer on screen *and* were not
 *     already freed, so an undo never resurrects a dead URL.
 *
 * Pure on purpose: blob lifetimes are easy to get wrong, so the decision is testable
 * without a browser.
 */

/** Anything the workbench can hold in a slot: a local blob URL plus its label. */
export interface UrlCarrier {
  url: string;
}

/**
 * URLs that are safe to revoke now.
 *
 * `previous` is the snapshot being dropped, `current` is what is on screen. A URL that
 * appears in both must survive — an undo could still be holding it, or the same photo
 * may sit in two slots.
 */
export function urlsToRevoke<T extends UrlCarrier>(
  previous: Array<T | undefined> | null | undefined,
  current: Array<T | undefined> | null | undefined,
): string[] {
  if (!previous || previous.length === 0) return [];

  const inUse = new Set<string>();
  for (const item of current ?? []) {
    if (item?.url) inUse.add(item.url);
  }

  const out: string[] = [];
  for (const item of previous) {
    if (!item?.url) continue;
    if (inUse.has(item.url)) continue;
    if (out.includes(item.url)) continue;
    out.push(item.url);
  }
  return out;
}
