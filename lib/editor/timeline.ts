/**
 * Pure timeline + geometry helpers for the photo workbench.
 * Kept free of DOM/React so the maths can be tested in plain Node.
 */

export interface FrameResolution {
  /** Slot currently on screen. */
  index: number;
  /** Seconds elapsed inside the current slot. */
  localTime: number;
  /** Seconds a single slot stays on screen. */
  slotDuration: number;
  /** Slot being cross-faded in, or null when no fade is active. */
  nextIndex: number | null;
  /** Cross-fade alpha for `nextIndex`, 0 → 1. */
  nextAlpha: number;
  /** Normalised progress through the whole clip, 0 → 1. */
  progress: number;
}

/** Aspect ratio from real dimensions first, then a "w:h" label, then 9:16. */
export function aspectOf(
  width: number | null,
  height: number | null,
  ratio: string | null,
): number {
  if (width && height) return width / height;
  if (ratio) {
    const [a, b] = ratio.split(":").map((part) => Number(part));
    if (a && b) return a / b;
  }
  return 9 / 16;
}

/** Clamp an aspect ratio into a drawable range. */
export function clampAspect(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0) return 9 / 16;
  return Math.min(3, Math.max(0.3, aspect));
}

/** Even-pixel canvas size for an aspect ratio, long edge capped. */
export function canvasSize(aspect: number, longEdge = 1280): { width: number; height: number } {
  const safe = clampAspect(aspect);
  const width = safe >= 1 ? longEdge : Math.round(longEdge * safe);
  const height = safe >= 1 ? Math.round(longEdge / safe) : longEdge;
  return { width: width + (width % 2), height: height + (height % 2) };
}

/**
 * Even-pixel canvas size where the *short* edge matches the requested quality,
 * which is how 720p / 1080p are usually understood for both portrait and
 * landscape records.
 */
export function sizeForShortEdge(
  aspect: number,
  shortEdge: number,
): { width: number; height: number } {
  const safe = clampAspect(aspect);
  const short = Math.max(240, Math.round(shortEdge));
  const long = Math.round(short * (safe >= 1 ? safe : 1 / safe));
  const width = safe >= 1 ? long : short;
  const height = safe >= 1 ? short : long;
  return { width: width + (width % 2), height: height + (height % 2) };
}

/** Total clip length in seconds, derived from the published runtime. */
export function clipLengthOf(durationS: number | null, slots: number): number {
  return Math.min(60, Math.max(2, durationS ?? slots * 1.5));
}

/** How long a cross-fade lasts, never longer than a third of a slot. */
export function fadeOf(slotDuration: number): number {
  return Math.min(0.55, slotDuration * 0.3);
}

/**
 * Resolve which slot(s) are visible at `time` seconds into the clip.
 * Times outside the clip wrap, which is what the looping preview wants.
 */
export function resolveFrame(
  time: number,
  clipLength: number,
  slots: number,
  fadeOverride?: number,
): FrameResolution {
  const total = Math.max(1, Math.floor(slots));
  const length = Math.max(0.001, clipLength);
  const slotDuration = length / total;
  const fade = fadeOverride ?? fadeOf(slotDuration);

  const clamped = Math.min(Math.max(0, time), length);
  const wrapped = clamped >= length ? length - 0.0001 : clamped;
  const index = Math.min(total - 1, Math.floor(wrapped / slotDuration));
  const localTime = wrapped - index * slotDuration;

  let nextIndex: number | null = null;
  let nextAlpha = 0;
  if (fade > 0 && localTime > slotDuration - fade) {
    nextIndex = (index + 1) % total;
    nextAlpha = Math.min(1, Math.max(0, (localTime - (slotDuration - fade)) / fade));
  }

  return {
    index,
    localTime,
    slotDuration,
    nextIndex,
    nextAlpha,
    progress: wrapped / length,
  };
}
