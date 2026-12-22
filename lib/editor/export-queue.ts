/**
 * The export queue: several filled workbenches lined up, recorded one after another.
 *
 * The workbench used to export exactly one clip per visit. Filling record #267, recording
 * it, then filling #38 and recording that meant going back and forth and re-typing the
 * same settings. A queue job is everything needed to record a clip *without* the editor
 * being open: the template identity, the render settings, the pacing, the framing, and the
 * photo blobs themselves.
 *
 * Blobs are the reason this cannot live in `localStorage` (strings only), so jobs go into
 * IndexedDB. That also means the honest caveat printed in the UI: the queue belongs to
 * this browser, this profile, and clearing site data drops it.
 *
 * The model and its maths are pure and DOM-free so they can be tested in plain Node; the
 * IndexedDB calls sit at the bottom and are only reached in the browser.
 */

import type { SlotTransform } from "@/lib/render/engine";

export const QUEUE_DB_NAME = "persona-export-queue";
export const QUEUE_DB_VERSION = 1;
export const QUEUE_STORE = "jobs";

/** Eight clips is already an evening of recording on a phone; more is a storage accident. */
export const MAX_QUEUE_JOBS = 8;
/** Same 30-slot ceiling the workbench enforces. */
export const MAX_QUEUE_SLOTS = 30;
export const MIN_CLIP_S = 2;
export const MAX_CLIP_S = 60;

export type QueueQuality = "720" | "1080" | "source";

export interface QueuedSlot {
  /** Original file name, kept so the tile can label itself. */
  name: string;
  blob: Blob;
}

export interface QueueJobInput {
  templateId: string;
  /** Human label for the queue row, e.g. "CapCut · Record #267". */
  title: string;
  presetId: string;
  /** Output pixels the job records at, already resolved from the quality choice. */
  width: number;
  height: number;
  slotCount: number;
  /** Clip length the job records, already resolved from the plan. */
  durationS: number;
  /** Per-slot seconds when the visitor pinned a rhythm, `null` for even tiling. */
  pacing: number[] | null;
  fill: "fill" | "fit";
  transforms: Array<SlotTransform | null>;
  quality: QueueQuality;
  fps: 30 | 60;
  /** One entry per slot; `null` is an empty slot. */
  slots: Array<QueuedSlot | null | undefined>;
}

export interface QueueJob extends QueueJobInput {
  id: string;
  createdAt: number;
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/**
 * Turn a filled workbench into a queue job, or `null` when there is nothing to record.
 *
 * Validation lives here rather than in the button so a job restored from storage, or
 * rebuilt by a future caller, is held to the same rules the recorder relies on.
 */
export function makeQueueJob(
  input: QueueJobInput,
  options: { now?: number; id?: string } = {},
): QueueJob | null {
  const slots = input.slots.slice(0, MAX_QUEUE_SLOTS).map((slot) => slot ?? null);
  const filled = slots.filter((slot): slot is QueuedSlot => Boolean(slot?.blob));
  if (filled.length === 0) return null;

  const now = options.now ?? Date.now();
  const pacing = input.pacing
    ? input.pacing
        .filter((seconds) => Number.isFinite(seconds))
        .slice(0, MAX_QUEUE_SLOTS)
        .map((seconds) => clampNumber(seconds, 0.2, 30, 1.5))
    : null;

  return {
    id: options.id ?? `${input.templateId}-${now}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
    templateId: input.templateId,
    title: input.title,
    presetId: input.presetId,
    width: Math.max(16, Math.round(clampNumber(input.width, 16, 4096, 1080))),
    height: Math.max(16, Math.round(clampNumber(input.height, 16, 4096, 1920))),
    slotCount: Math.max(filled.length, Math.round(clampNumber(input.slotCount, 1, MAX_QUEUE_SLOTS, filled.length))),
    durationS: clampNumber(input.durationS, MIN_CLIP_S, MAX_CLIP_S, filled.length * 1.5),
    pacing: pacing && pacing.length > 0 && input.pacing?.length ? pacing : null,
    fill: input.fill === "fit" ? "fit" : "fill",
    transforms: slots.map((_, index) => input.transforms[index] ?? null),
    quality: input.quality === "720" || input.quality === "source" ? input.quality : "1080",
    fps: input.fps === 60 ? 60 : 30,
    slots,
  };
}

export function queueJobFilledSlots(job: QueueJob): number {
  return job.slots.filter((slot) => Boolean(slot?.blob)).length;
}

export function queueJobBytes(job: QueueJob): number {
  return job.slots.reduce((total, slot) => total + (slot?.blob?.size ?? 0), 0);
}

export interface QueueTotals {
  jobs: number;
  slots: number;
  bytes: number;
  seconds: number;
}

/** What the queue line promises before anything is recorded. */
export function queueTotals(jobs: QueueJob[]): QueueTotals {
  return jobs.reduce<QueueTotals>(
    (totals, job) => ({
      jobs: totals.jobs + 1,
      slots: totals.slots + queueJobFilledSlots(job),
      bytes: totals.bytes + queueJobBytes(job),
      seconds: totals.seconds + (Number.isFinite(job.durationS) ? job.durationS : 0),
    }),
    { jobs: 0, slots: 0, bytes: 0, seconds: 0 },
  );
}

function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function durationLabel(seconds: number): string {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** One queue row, e.g. "Record #267 · 15 slot · 41.9 s · 1080p · 30 fps · 12 MB". */
export function queueJobLabel(job: QueueJob): string {
  const pixels = job.width >= job.height ? `${job.width}×${job.height}` : `${job.width}×${job.height}`;
  return [
    job.title,
    `${queueJobFilledSlots(job)}/${job.slotCount} slot`,
    `${job.durationS.toFixed(1)} s`,
    pixels,
    `${job.fps} fps`,
    sizeLabel(queueJobBytes(job)),
  ].join(" · ");
}

/** "3 klip · 41 slot · 2:06 total · 84.2 MB" for the queue header. */
export function queueSummaryLabel(jobs: QueueJob[]): string {
  const totals = queueTotals(jobs);
  if (totals.jobs === 0) return "Antrean kosong";
  const clip = totals.jobs === 1 ? "klip" : "klip";
  return `${totals.jobs} ${clip} · ${totals.slots} slot · ${durationLabel(totals.seconds)} total · ${sizeLabel(totals.bytes)}`;
}

/** Which job is up next, and what the row should say while the queue runs. */
export function queueProgressLabel(jobs: QueueJob[], index: number): string {
  const total = jobs.length;
  const safe = Math.min(Math.max(0, index), Math.max(0, total - 1));
  const job = jobs[safe];
  if (!job) return "Antrean kosong";
  return `Merekam ${safe + 1} dari ${total} · ${job.title} · ${job.durationS.toFixed(1)} s`;
}

/* ------------------------------------------------------------ the storage */

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Browser ini nggak punya penyimpanan IndexedDB."));
      return;
    }
    const request = indexedDB.open(QUEUE_DB_NAME, QUEUE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Gagal membuka antrean."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openQueueDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(QUEUE_STORE, mode);
      const store = transaction.objectStore(QUEUE_STORE);
      let result: T | undefined;
      const request = run(store);
      if (request) request.onsuccess = () => (result = request.result);
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Gagal menulis antrean."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Antrean dibatalkan."));
    });
  } finally {
    db.close();
  }
}

/** Oldest first: the queue records in the order the visitor filled it. */
export async function readQueue(): Promise<QueueJob[]> {
  const jobs = (await withStore<QueueJob[]>("readonly", (store) => store.getAll())) ?? [];
  return jobs.filter((job) => job && typeof job.id === "string").sort((a, b) => a.createdAt - b.createdAt);
}

/** Save a job, refusing to grow the queue past `MAX_QUEUE_JOBS`. */
export async function saveQueueJob(job: QueueJob): Promise<QueueJob[]> {
  const current = await readQueue();
  if (current.length >= MAX_QUEUE_JOBS && !current.some((entry) => entry.id === job.id)) {
    throw new Error(
      `Antrean sudah penuh (${MAX_QUEUE_JOBS} klip). Rekam atau hapus satu dulu.`,
    );
  }
  await withStore("readwrite", (store) => store.put(job));
  return readQueue();
}

export async function deleteQueueJob(id: string): Promise<QueueJob[]> {
  await withStore("readwrite", (store) => store.delete(id));
  return readQueue();
}

export async function clearQueue(): Promise<void> {
  await withStore("readwrite", (store) => store.clear());
}
