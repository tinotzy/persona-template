/**
 * Per-slot timing that our own scrape recorded — pure, no network, no guessing.
 *
 * `scripts/import-templary.mjs` writes `data/source/editor.json` next to the
 * catalog: one entry per template, holding `replaceableSlots[]` with the
 * `startTime`/`endTime` the scraper could read straight off the project
 * structure. Those numbers are the template's own schedule, so they are the
 * best pacing source available — better than a page read (which usually finds
 * nothing, see `source-timing.ts`) and better than tiling the runtime evenly.
 *
 * The rules are the same strictness as the page reader, because a wrong
 * schedule is worse than no schedule:
 *   - the proof must carry exactly as many slots as the catalog row publishes;
 *   - every slot needs a start, an end and a positive length;
 *   - boundaries must sit inside the published runtime (±0.75 s);
 *   - slots must not overlap in a way that would show two photos at once;
 *   - duplicate ranges are collapsed, since a project often lists the same
 *     replaceable range under more than one key.
 *
 * Anything else returns `null` and the workbench keeps its even tiling.
 */

import {
  scheduleFromTimings,
  type TimedElement,
  type TimingEvidence,
} from "@/lib/data/source-timing";

/** One replaceable range as the scraper wrote it. Every field is nullable. */
export interface EditorSlotProof {
  index: number | null;
  startTime: number | null;
  endTime: number | null;
  duration: number | null;
}

/** The per-template entry in `data/source/editor.json`. */
export interface EditorProof {
  replaceableSlots?: unknown;
  timelineAvailable?: boolean;
  timelineElements?: number;
  [key: string]: unknown;
}

/** The bucket label the proof schedule reports as its provenance. */
export const PROOF_BUCKET = "hasil scrape · replaceableSlots";

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Read one proof entry defensively: the file is generated, so a hand-edited or
 * half-written row must degrade to "no proof" rather than throw at build time.
 */
export function proofSlots(proof: unknown): EditorSlotProof[] {
  if (!proof || typeof proof !== "object") return [];
  const raw = (proof as EditorProof).replaceableSlots;
  if (!Array.isArray(raw)) return [];

  return raw
    .map((slot) => {
      if (!slot || typeof slot !== "object") return null;
      const item = slot as Record<string, unknown>;
      return {
        index: num(item.index),
        startTime: num(item.startTime),
        endTime: num(item.endTime),
        duration: num(item.duration),
      } satisfies EditorSlotProof;
    })
    .filter((slot): slot is EditorSlotProof => slot !== null);
}

/**
 * Proof entry -> schedule, or `null` when it does not match the catalog row.
 *
 * The heavy lifting (count, bounds, overlap, de-duplication) is shared with the
 * page reader so both sources of timing obey exactly one rule set.
 */
export function timingsFromProof(
  proof: unknown,
  options: { slots: number | null; durationS: number | null },
): TimingEvidence | null {
  const slots = proofSlots(proof);
  if (slots.length === 0) return null;

  const elements: TimedElement[] = [];
  for (const slot of slots) {
    if (slot.startTime === null || slot.endTime === null) continue;
    elements.push({
      start: slot.startTime,
      end: slot.endTime,
      type: "image",
      bucket: PROOF_BUCKET,
    });
  }

  return scheduleFromTimings(elements, options);
}

/** Convenience for the API route: proofs map in, schedule (or `null`) out. */
export function findProofTiming(
  proofs: Record<string, unknown> | null | undefined,
  id: string,
  options: { slots: number | null; durationS: number | null },
): TimingEvidence | null {
  if (!proofs) return null;
  const proof = proofs[String(id)];
  if (!proof) return null;
  return timingsFromProof(proof, options);
}

/* ------------------------------------------------- where a proof comes from */

/**
 * `store` is a proof an operator uploaded through the admin area, `scrape` is the
 * one bundled with the deployment. They are kept apart because they answer a
 * different question for the visitor: an imported catalogue is edited by hand and
 * its proof can change between two page loads, while the bundled one only moves when
 * the code does.
 */
export type ProofSource = "store" | "scrape";

export interface ProofHit {
  timing: TimingEvidence;
  source: ProofSource;
}

/**
 * The proof that wins, in order of authority: what an operator imported, then what
 * shipped with the build. Returns `null` when neither has a usable schedule, which
 * is what sends the caller on to the source page.
 */
export function resolveProofTiming(
  storeProofs: Record<string, unknown> | null | undefined,
  bundledProofs: Record<string, unknown> | null | undefined,
  id: string,
  options: { slots: number | null; durationS: number | null },
): ProofHit | null {
  const fromStore = findProofTiming(storeProofs, id, options);
  if (fromStore) return { timing: fromStore, source: "store" };

  const fromBundle = findProofTiming(bundledProofs, id, options);
  if (fromBundle) return { timing: fromBundle, source: "scrape" };

  return null;
}

/* ----------------------------------------------------- import sanitisation */

const MAX_PROOF_ENTRIES = 5000;

export interface ProofSanitisation {
  proofs: Record<string, unknown>;
  /** Entries dropped because they carried no usable slot range. */
  dropped: number;
  /** Ranges dropped inside an entry that survived. */
  partial: number;
}

/**
 * Clean an imported `editor` / `editorProofs` block before it is stored.
 *
 * The import path is a human pasting JSON, so nothing here may throw and nothing may
 * be trusted: ids are strings, each entry keeps only slot ranges with real numbers
 * (`end > start`, both finite), and an entry left with no range is dropped entirely.
 * Whatever survives still has to pass `timingsFromProof` against the catalog row at
 * read time, so a stale proof can only ever produce "no schedule", never a wrong one.
 */
export function sanitizeProofEntries(input: unknown): ProofSanitisation {
  const proofs: Record<string, unknown> = {};
  let dropped = 0;
  let partial = 0;

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { proofs, dropped, partial };
  }

  const entries = Object.entries(input as Record<string, unknown>);
  for (const [id, entry] of entries.slice(0, MAX_PROOF_ENTRIES)) {
    if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
    const slots = proofSlots(entry);
    const usable = slots.filter(
      (slot) =>
        slot.startTime !== null &&
        slot.endTime !== null &&
        Number.isFinite(slot.startTime) &&
        Number.isFinite(slot.endTime) &&
        slot.endTime > slot.startTime,
    );
    if (usable.length === 0) {
      dropped += 1;
      continue;
    }
    partial += slots.length - usable.length;
    proofs[id] = {
      replaceableSlots: usable.sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0)),
    };
  }

  if (entries.length > MAX_PROOF_ENTRIES) {
    dropped += entries.length - MAX_PROOF_ENTRIES;
  }

  return { proofs, dropped, partial };
}
