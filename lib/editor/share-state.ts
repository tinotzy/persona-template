/**
 * The workbench's settings, encoded into the URL hash.
 *
 * Everything the visitor sets up before exporting — the schedule they typed, the
 * preset, fill/fit, resolution, fps, and per-slot framing — used to vanish on
 * reload. Photos cannot travel (they are local blobs, never uploaded), but the
 * *recipe* can, so a refresh or a shared link restores it.
 *
 * The format is deliberately boring text, not base64 JSON: it stays readable,
 * survives being pasted around, and degrades key by key — a hash with one broken
 * field still restores the others.
 *
 *   #v1;p=3.2,3.4,3.2;e=whip-reel;f=fill;q=1080;r=30;g=1:1.25:0.1:-0.2
 *
 *   v  format version (unknown versions are ignored entirely)
 *   p  per-slot pacing in seconds, comma separated
 *   e  preset id (validated by the caller against the engine's presets)
 *   f  fit mode: fill | fit
 *   q  quality: 720 | 1080 | source
 *   r  fps: 30 | 60
 *   g  framings for slots that differ from the default: idx:zoom:offsetX:offsetY
 *
 * Nothing here invents data: a field that is missing, malformed or out of range is
 * dropped, and the workbench keeps its own default for it.
 */

export const SHARE_VERSION = 1;

/** Above this the hash stops being a link people can paste; transforms go first. */
export const MAX_HASH_LENGTH = 1800;

const MAX_ENTRIES = 30;
const FIT_MODES = ["fill", "fit"] as const;
const QUALITIES = ["720", "1080", "source"] as const;
const FPS_VALUES = [30, 60] as const;
const MIN_SLOT_S = 0.2;
const MAX_SLOT_S = 30;

export interface ShareFraming {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

/** What a hash can restore. `null` means "leave the workbench's own value alone". */
export interface ShareState {
  pacing: number[] | null;
  presetId: string | null;
  fit: (typeof FIT_MODES)[number] | null;
  quality: (typeof QUALITIES)[number] | null;
  fps: (typeof FPS_VALUES)[number] | null;
  transforms: Array<ShareFraming | null> | null;
}

export interface ShareInput {
  pacing?: number[] | null;
  presetId?: string | null;
  fit?: string | null;
  quality?: string | null;
  fps?: number | null;
  transforms?: Array<ShareFraming | null> | null;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Trim `1.50` to `1.5` and `0` to `0`, so equal recipes produce equal links. */
function num(value: number, digits: number): string {
  return String(round(value, digits));
}

function isFraming(value: ShareFraming | null | undefined): value is ShareFraming {
  if (!value) return false;
  const zoom = finite(value.zoom);
  const offsetX = finite(value.offsetX);
  const offsetY = finite(value.offsetY);
  if (zoom === null || offsetX === null || offsetY === null) return false;
  return zoom > 0 && zoom <= 10 && Math.abs(offsetX) <= 1 && Math.abs(offsetY) <= 1;
}

/** A framing equal to the default carries no information, so it is not sent. */
function isDefaultFraming(value: ShareFraming): boolean {
  return (
    Math.abs(value.zoom - 1) < 0.001 &&
    Math.abs(value.offsetX) < 0.001 &&
    Math.abs(value.offsetY) < 0.001
  );
}

function encodePacing(pacing: number[] | null | undefined): string | null {
  if (!Array.isArray(pacing) || pacing.length === 0 || pacing.length > MAX_ENTRIES) return null;
  const values: string[] = [];
  for (const value of pacing) {
    const seconds = finite(value);
    if (seconds === null || seconds < MIN_SLOT_S || seconds > MAX_SLOT_S) return null;
    values.push(num(seconds, 2));
  }
  return values.join(",");
}

function encodeTransforms(
  transforms: Array<ShareFraming | null> | null | undefined,
): string | null {
  if (!Array.isArray(transforms) || transforms.length === 0) return null;
  const parts: string[] = [];
  transforms.slice(0, MAX_ENTRIES).forEach((framing, index) => {
    if (!isFraming(framing) || isDefaultFraming(framing)) return;
    parts.push(
      [index, num(framing.zoom, 2), num(framing.offsetX, 3), num(framing.offsetY, 3)].join(":"),
    );
  });
  return parts.length > 0 ? parts.join(",") : null;
}

/**
 * Settings -> `#v1;…`. Returns an empty string when there is nothing worth
 * carrying, which the caller uses to keep the URL clean.
 */
export function encodeShareState(state: ShareInput): string {
  const parts: string[] = [`v${SHARE_VERSION}`];

  const pacing = encodePacing(state.pacing ?? null);
  if (pacing) parts.push(`p=${pacing}`);

  if (typeof state.presetId === "string" && /^[a-z0-9-]{1,32}$/.test(state.presetId)) {
    parts.push(`e=${state.presetId}`);
  }
  if (FIT_MODES.includes(state.fit as (typeof FIT_MODES)[number])) parts.push(`f=${state.fit}`);
  if (QUALITIES.includes(state.quality as (typeof QUALITIES)[number])) {
    parts.push(`q=${state.quality}`);
  }
  if (FPS_VALUES.includes(state.fps as (typeof FPS_VALUES)[number])) parts.push(`r=${state.fps}`);

  // Framing is the bulkiest part, so it is what gets sacrificed for a pasteable URL.
  const transforms = encodeTransforms(state.transforms ?? null);
  if (transforms && parts.join(";").length + transforms.length + 3 <= MAX_HASH_LENGTH) {
    parts.push(`g=${transforms}`);
  }

  return parts.length > 1 ? `#${parts.join(";")}` : "";
}

function decodePacing(raw: string | undefined): number[] | null {
  if (!raw) return null;
  const values = raw.split(",").map((piece) => Number(piece.trim()));
  if (values.length === 0 || values.length > MAX_ENTRIES) return null;
  for (const value of values) {
    if (!Number.isFinite(value) || value < MIN_SLOT_S || value > MAX_SLOT_S) return null;
  }
  return values.map((value) => round(value, 2));
}

function decodeTransforms(raw: string | undefined): Array<ShareFraming | null> | null {
  if (!raw) return null;
  const out: Array<ShareFraming | null> = [];
  for (const part of raw.split(",")) {
    const [indexRaw, zoomRaw, offsetXRaw, offsetYRaw] = part.split(":");
    const index = Number(indexRaw);
    const zoom = Number(zoomRaw);
    const offsetX = Number(offsetXRaw);
    const offsetY = Number(offsetYRaw);
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= MAX_ENTRIES ||
      !Number.isFinite(zoom) ||
      !Number.isFinite(offsetX) ||
      !Number.isFinite(offsetY)
    ) {
      continue;
    }
    const framing = { zoom: round(zoom, 2), offsetX: round(offsetX, 3), offsetY: round(offsetY, 3) };
    if (!isFraming(framing)) continue;
    while (out.length < index) out.push(null);
    out[index] = framing;
  }
  return out.length > 0 ? out : null;
}

/**
 * `#v1;…` -> settings. Returns `null` for a hash that is absent, of another
 * version, or carries nothing usable — never a half-applied state.
 */
export function decodeShareState(hash: string | null | undefined): ShareState | null {
  if (!hash) return null;
  const body = hash.replace(/^#/, "");
  if (!body) return null;

  const segments = body.split(";");
  const version = segments.shift() ?? "";
  if (version !== `v${SHARE_VERSION}`) return null;

  const fields = new Map<string, string>();
  for (const segment of segments) {
    const at = segment.indexOf("=");
    if (at <= 0) continue;
    fields.set(segment.slice(0, at), segment.slice(at + 1));
  }

  const presetRaw = fields.get("e");
  const fitRaw = fields.get("f");
  const qualityRaw = fields.get("q");
  const fpsRaw = Number(fields.get("r"));

  const state: ShareState = {
    pacing: decodePacing(fields.get("p")),
    presetId: presetRaw && /^[a-z0-9-]{1,32}$/.test(presetRaw) ? presetRaw : null,
    fit: FIT_MODES.includes(fitRaw as (typeof FIT_MODES)[number])
      ? (fitRaw as (typeof FIT_MODES)[number])
      : null,
    quality: QUALITIES.includes(qualityRaw as (typeof QUALITIES)[number])
      ? (qualityRaw as (typeof QUALITIES)[number])
      : null,
    fps: FPS_VALUES.includes(fpsRaw as (typeof FPS_VALUES)[number])
      ? (fpsRaw as (typeof FPS_VALUES)[number])
      : null,
    transforms: decodeTransforms(fields.get("g")),
  };

  const empty =
    state.pacing === null &&
    state.presetId === null &&
    state.fit === null &&
    state.quality === null &&
    state.fps === null &&
    state.transforms === null;

  return empty ? null : state;
}
