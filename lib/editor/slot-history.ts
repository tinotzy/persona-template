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

/* ------------------------------------------------------------- the history */

/**
 * A bounded undo/redo history over snapshots of the slot area.
 *
 * Kept as plain data with pure transitions, because the interesting cases are the
 * boundaries: pushing past the cap, undoing at the start, redoing after a new edit
 * (which must invalidate the redo branch), and knowing exactly which snapshots fell out
 * of the history so their blob URLs can be freed.
 */
export interface HistoryState<T> {
  past: T[];
  future: T[];
}

export interface HistoryStep<T> {
  state: HistoryState<T>;
  restored: T;
}

export const HISTORY_LIMIT = 8;

export function emptyHistory<T>(): HistoryState<T> {
  return { past: [], future: [] };
}

/**
 * Record a snapshot before a change. A new edit always drops the redo branch: those
 * futures describe a timeline that no longer exists.
 */
export function pushSnapshot<T>(
  state: HistoryState<T>,
  snapshot: T,
  limit = HISTORY_LIMIT,
): HistoryState<T> {
  const cap = Math.max(1, limit);
  return { past: [...state.past, snapshot].slice(-cap), future: [] };
}

/** Step back one snapshot, keeping what is on screen now as the next redo target. */
export function undoSnapshot<T>(state: HistoryState<T>, current: T): HistoryStep<T> | null {
  if (state.past.length === 0) return null;
  const restored = state.past[state.past.length - 1] as T;
  return {
    state: { past: state.past.slice(0, -1), future: [...state.future, current] },
    restored,
  };
}

/** Step forward again, after an undo and before any new edit. */
export function redoSnapshot<T>(state: HistoryState<T>, current: T): HistoryStep<T> | null {
  if (state.future.length === 0) return null;
  const restored = state.future[state.future.length - 1] as T;
  return {
    state: { past: [...state.past, current], future: state.future.slice(0, -1) },
    restored,
  };
}

/** Snapshots that were in `before` but are gone from `after` (evicted or superseded). */
export function droppedSnapshots<T>(before: HistoryState<T>, after: HistoryState<T>): T[] {
  const kept = new Set<T>([...after.past, ...after.future]);
  const dropped: T[] = [];
  for (const snapshot of [...before.past, ...before.future]) {
    if (!kept.has(snapshot) && !dropped.includes(snapshot)) dropped.push(snapshot);
  }
  return dropped;
}

/**
 * Every URL still referenced by the slots on screen or by any snapshot in the history.
 *
 * Callers pass the snapshot payloads whose slots they want counted, because a snapshot
 * usually carries more than the list (framing, a label), and this module must not care
 * about that shape.
 */
export function urlsInUse<T extends UrlCarrier>(
  current: Array<T | undefined> | null | undefined,
  snapshots: Array<Array<T | undefined> | null | undefined> = [],
): Set<string> {
  const inUse = new Set<string>();
  const add = (list: Array<T | undefined> | null | undefined) => {
    for (const item of list ?? []) {
      if (item?.url) inUse.add(item.url);
    }
  };
  add(current);
  for (const snapshot of snapshots) add(snapshot);
  return inUse;
}
