/**
 * Per-slot timing as published by the source page — pure, no network.
 *
 * The catalog endpoints (`/api/templates`, `/api/t/{id}`) publish only derived
 * fields: slot count, ratio, runtime, a flattened preview MP4. Whether the real
 * per-slot timing is reachable depends on the template page: some builds embed a
 * structure object (`timeline` / `slots` / `layers` / `tracks`) inside the served
 * HTML, which is exactly what `tools/scraper.js` reads.
 *
 * This module looks for that structure in the HTML, and it is deliberately
 * strict: it returns a schedule only when the evidence matches the published
 * catalog row — same slot count, boundaries inside the published runtime, media
 * elements only. Anything else is `null`, and the workbench keeps its even
 * tiling. No timing is ever derived by guessing where a cut might be.
 */

/** A timed media element found in the page's embedded JSON. */
export interface TimedElement {
  start: number;
  end: number;
  /** Best-effort type label, used only to rank candidates. */
  type: string;
  /** The key the array lived under, e.g. `timeline` or `slots`. */
  bucket: string;
}

export interface TimingEvidence {
  durations: number[];
  /** Where in the page the schedule came from, for the provenance line. */
  bucket: string;
  startS: number;
  endS: number;
}

const MEDIA_TYPE = /image|photo|video|media|clip|asset|layer|picture|frame/i;
const TEXT_TYPE = /text|caption|title|subtitle|sticker/i;
const STRUCTURE_KEY = /timeline|structure|struktur|slots?|tracks?|composition|sequence|layers?/i;
const TIMING_TOLERANCE_S = 0.75;

/* --------------------------------------------------------------- blob hunt */

/**
 * Pull every JSON document the page embeds.
 *
 * Four shapes are covered, because a source can ship any of them:
 *   - `<script id="__NEXT_DATA__" type="application/json">{…}</script>`
 *   - `<script type="application/json">{…}</script>`
 *   - `self.__next_f.push([1,"…escaped JSON…"])` flight chunks
 *   - a bare `{"…"}` payload inside a script without a type
 *
 * A document that does not parse is skipped: a broken page is not evidence.
 */
export function extractJsonBlobs(html: string): unknown[] {
  const blobs: unknown[] = [];
  const push = (raw: string) => {
    const text = raw.trim();
    if (!text || (text[0] !== "{" && text[0] !== "[")) return;
    try {
      blobs.push(JSON.parse(text));
    } catch {
      // not our JSON — ignore
    }
  };

  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";
    if (!body.trim()) continue;
    if (/id=["']__NEXT_DATA__["']/i.test(attrs) || /type=["']application\/json["']/i.test(attrs)) {
      push(body);
      continue;
    }
    if (/type=["']application\/ld\+json["']/i.test(attrs)) continue;
    // Flight chunks: several pushes per script, each carrying a JSON string.
    const flightRe = /\.push\(\s*\[\s*\d+\s*,\s*("(?:[^"\\]|\\.)*")/g;
    let flight: RegExpExecArray | null;
    let found = false;
    while ((flight = flightRe.exec(body)) !== null) {
      found = true;
      try {
        push(JSON.parse(flight[1] as string) as string);
      } catch {
        // bad chunk — ignore
      }
    }
    // A plain JSON script (no type, no flight wrapper) is still worth a try.
    if (!found) push(body);
  }

  // Very large pages sometimes inline the payload without a <script> wrapper.
  if (blobs.length === 0) {
    const inline = html.match(/\{"(?:props|pageProps|structure|timeline)"[\s\S]*?\}(?=\s*<\/)/);
    if (inline) push(inline[0]);
  }

  return blobs;
}

/* ------------------------------------------------------------------ walking */

interface WalkBudget {
  nodes: number;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** `start`/`end`, `startTime`/`endTime`, `from`/`to` — whichever the build uses. */
function rangeOf(item: Record<string, unknown>): { start: number; end: number } | null {
  const start = num(item.start ?? item.startTime ?? item.from ?? item.in);
  const end = num(item.end ?? item.endTime ?? item.to ?? item.out);
  if (start === null || end === null) return null;
  if (end <= start) return null;
  return { start, end };
}

function typeOf(item: Record<string, unknown>): string {
  return (
    text(item.type) ??
    text(item.kind) ??
    text(item.role) ??
    text(item.layerType) ??
    text(item.mediaType) ??
    ""
  );
}

function looksMedia(item: Record<string, unknown>): boolean {
  const type = typeOf(item);
  if (TEXT_TYPE.test(type)) return false;
  if (MEDIA_TYPE.test(type)) return true;
  // No usable type label: accept only when the item points at a file.
  return Boolean(
    text(item.assetUrl) ??
      text(item.url) ??
      text(item.src) ??
      text(item.thumbnail) ??
      text(item.path),
  );
}

/**
 * Collect every array of timed objects, remembering the key it sat under.
 * Depth and node count are bounded so a hostile or gigantic payload cannot hang
 * the render — the caller only needs one good schedule.
 */
export function collectTimedElements(blobs: unknown[]): TimedElement[] {
  const out: TimedElement[] = [];
  const budget: WalkBudget = { nodes: 0 };

  const visit = (value: unknown, key: string, depth: number) => {
    if (budget.nodes > 200_000 || depth > 14) return;
    budget.nodes += 1;

    if (Array.isArray(value)) {
      const items = value.filter(isObject);
      if (items.length >= 2) {
        const bucket = STRUCTURE_KEY.test(key) ? key : "";
        for (const item of items) {
          const range = rangeOf(item);
          if (!range) continue;
          if (!looksMedia(item)) continue;
          out.push({ start: range.start, end: range.end, type: typeOf(item), bucket });
        }
      }
      value.forEach((child) => visit(child, key, depth + 1));
      return;
    }

    if (!isObject(value)) return;
    for (const [childKey, child] of Object.entries(value)) {
      visit(child, childKey, depth + 1);
    }
  };

  for (const blob of blobs) visit(blob, "", 0);
  return out;
}

/* ------------------------------------------------------------- the decision */

/**
 * Turn the timed elements into a per-slot schedule, or `null`.
 *
 * Accepted only when the evidence is exact enough to trust:
 *   - at least two slots, and as many elements as the catalog row publishes;
 *   - every element starts inside the published runtime;
 *   - the boundaries do not overlap in a way that would double-count time.
 *
 * The durations are taken from the elements themselves, so the clip length the
 * workbench ends up with is the source's own runtime, not a redistribution.
 */
export function scheduleFromTimings(
  elements: TimedElement[],
  options: { slots: number | null; durationS: number | null },
): TimingEvidence | null {
  const slots = options.slots;
  if (!slots || slots < 2) return null;

  const ordered = [...elements]
    .filter((element) => Number.isFinite(element.start) && Number.isFinite(element.end))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  // De-duplicate: the same layer often appears in `timeline` and in `slots`.
  const unique: TimedElement[] = [];
  for (const element of ordered) {
    const duplicate = unique.some(
      (kept) =>
        Math.abs(kept.start - element.start) < 0.02 && Math.abs(kept.end - element.end) < 0.02,
    );
    if (!duplicate) unique.push(element);
  }

  if (unique.length !== slots) return null;

  const durationS = options.durationS;
  if (durationS !== null && Number.isFinite(durationS)) {
    for (const element of unique) {
      if (element.start < -TIMING_TOLERANCE_S) return null;
      if (element.end > durationS + TIMING_TOLERANCE_S) return null;
    }
  }

  // Overlapping elements would make a single slot show two photos at once.
  for (let index = 1; index < unique.length; index += 1) {
    const previous = unique[index - 1] as TimedElement;
    const current = unique[index] as TimedElement;
    if (current.start < previous.end - 0.02) return null;
  }

  const durations = unique.map((element) => Math.round((element.end - element.start) * 1000) / 1000);
  if (durations.some((value) => !(value > 0))) return null;

  const bucket = unique.find((element) => element.bucket)?.bucket ?? "";
  return {
    durations,
    bucket,
    startS: unique[0]?.start ?? 0,
    endS: unique[unique.length - 1]?.end ?? 0,
  };
}

/** Convenience: HTML in, schedule (or `null`) out. */
export function findSlotTimings(
  html: string,
  options: { slots: number | null; durationS: number | null },
): TimingEvidence | null {
  if (!html) return null;
  const blobs = extractJsonBlobs(html);
  if (blobs.length === 0) return null;
  return scheduleFromTimings(collectTimedElements(blobs), options);
}
