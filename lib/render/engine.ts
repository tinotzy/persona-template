/**
 * Persona Render Engine v1 — our own template runtime.
 *
 * The upstream catalog only publishes derived assets (cover, preview MP4, slot
 * count, ratio, runtime). Its CapCut / Alight Motion project files are never
 * exposed, so their real transitions cannot be reproduced. This engine is the
 * honest alternative we control end to end: a small preset language, a
 * deterministic timeline and a pure scene graph.
 *
 * Everything here is free of DOM and network access, so the same code that
 * paints the browser canvas can be asserted in plain Node
 * (scripts/check-render.mjs).
 */

export const PAPER = "#F5F0E6";
export const INK = "#151515";
export const YELLOW = "#FFD928";
export const BLUE = "#9CCBFF";
export const CORAL = "#FF8D7A";
export const GREEN = "#B7E29B";

export type PresetId = "slab-cut" | "whip-reel" | "flash-sheet" | "wipe-strip";

export type TransitionKind =
  | "cut"
  | "crossfade"
  | "slide"
  | "whip"
  | "punch"
  | "wipe"
  | "flash";

export type MotionKind = "push-in" | "kenburns" | "drift" | "hold";

export type EasingKind = "linear" | "ease-out-cubic" | "ease-in-out" | "ease-out-back";

export type ChromeKind = "bars" | "frame" | "none";

export interface PresetDef {
  id: PresetId;
  /** Shown in the workbench picker. */
  name: string;
  /** One line describing what the preset actually does. */
  blurb: string;
  /** Transition kinds, cycled slot by slot. */
  transitions: TransitionKind[];
  /** Transition length as a share of one slot. */
  transitionShare: number;
  /** Hard cap for a transition, in seconds. */
  maxTransitionS: number;
  motion: MotionKind;
  easing: EasingKind;
  chrome: ChromeKind;
  accent: string;
}

const slabCut: PresetDef = {
  id: "slab-cut",
  name: "Slab cut",
  blurb: "Potongan keras, punch-in di tiap slot genap, slab progres berwarna.",
  transitions: ["cut", "punch"],
  transitionShare: 0.2,
  maxTransitionS: 0.34,
  motion: "push-in",
  easing: "ease-out-cubic",
  chrome: "bars",
  accent: YELLOW,
};

const whipReel: PresetDef = {
  id: "whip-reel",
  name: "Whip reel",
  blurb: "Whip pan searah dengan sapuan terang, plus drift Ken Burns pelan.",
  transitions: ["whip", "slide"],
  transitionShare: 0.3,
  maxTransitionS: 0.46,
  motion: "kenburns",
  easing: "ease-in-out",
  chrome: "bars",
  accent: BLUE,
};

const flashSheet: PresetDef = {
  id: "flash-sheet",
  name: "Flash sheet",
  blurb: "Kilatan terang antar slot, potongan keras, frame tipis di tepi.",
  transitions: ["flash", "cut"],
  transitionShare: 0.24,
  maxTransitionS: 0.38,
  motion: "drift",
  easing: "ease-out-cubic",
  chrome: "frame",
  accent: CORAL,
};

const wipeStrip: PresetDef = {
  id: "wipe-strip",
  name: "Wipe strip",
  blurb: "Wipe vertikal dengan tepi berwarna, lalu crossfade halus.",
  transitions: ["wipe", "crossfade"],
  transitionShare: 0.32,
  maxTransitionS: 0.5,
  motion: "kenburns",
  easing: "ease-in-out",
  chrome: "bars",
  accent: GREEN,
};

export const PRESETS: PresetDef[] = [slabCut, whipReel, flashSheet, wipeStrip];

export function presetById(id: PresetId): PresetDef {
  return PRESETS.find((preset) => preset.id === id) ?? slabCut;
}

/** Stable positive hash — the same seed always picks the same look. */
export function hashSeed(seed: string): number {
  let value = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return Math.abs(value);
}

/**
 * Default preset for a catalog record. Deterministic: the same record always
 * gets the same look, and short templates lean on the snappier presets.
 */
export function presetFor(seed: string, slots: number | null): PresetId {
  const count = slots && slots > 0 ? slots : 3;
  if (count <= 2) return "flash-sheet";
  if (count >= 6) return "whip-reel";
  const order: PresetId[] = ["slab-cut", "whip-reel", "wipe-strip", "flash-sheet"];
  return order[hashSeed(`${seed}:${count}`) % order.length] ?? "slab-cut";
}

/* ------------------------------------------------------------------ easing */

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function ease(kind: EasingKind, raw: number): number {
  const x = clamp01(raw);
  switch (kind) {
    case "ease-out-cubic":
      return 1 - (1 - x) ** 3;
    case "ease-in-out":
      return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
    case "ease-out-back": {
      const c = 1.70158;
      const p = x - 1;
      return 1 + (c + 1) * p ** 3 + c * p ** 2;
    }
    default:
      return x;
  }
}

/* -------------------------------------------------------------------- plan */

export interface Transition {
  kind: TransitionKind;
  durationS: number;
  easing: EasingKind;
}

export interface Segment {
  index: number;
  start: number;
  end: number;
  /** Transition played at the beginning of this segment (null on the first). */
  transitionIn: Transition | null;
}

export interface Plan {
  preset: PresetId;
  presetName: string;
  durationS: number;
  slotDuration: number;
  slotCount: number;
  segments: Segment[];
  /** True when the schedule came from explicit per-slot durations. */
  custom: boolean;
  /** Resolved seconds per slot — always `slotCount` entries. */
  slotDurations: number[];
}

/** Bounds for a single slot, and for the whole clip. */
export const MIN_SLOT_S = 0.2;
export const MAX_SLOT_S = 30;
export const MAX_CLIP_S = 60;
/**
 * Ceiling for every slot count in the product: the workbench's slot strip, the
 * schedule, and the pacing reader. 24 was too low — the catalog publishes records
 * with up to 27 slots, and a 15-slot template silently lost three slots.
 */
export const MAX_PLAN_SLOTS = 30;

function roundMs(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Normalise a hand-set (or scraped) pacing list.
 *
 * Anything unusable — a non-array, an empty list, more slots than the engine
 * draws, or a single non-positive/NaN entry — returns `null` so the caller falls
 * back to even tiling instead of rendering a schedule nobody asked for.
 */
export function sanitizeSlotDurations(values: number[] | null | undefined): number[] | null {
  if (!Array.isArray(values) || values.length === 0) return null;
  if (values.length > MAX_PLAN_SLOTS) return null;
  const cleaned: number[] = [];
  for (const value of values) {
    if (!Number.isFinite(value) || value <= 0) return null;
    cleaned.push(roundMs(Math.min(MAX_SLOT_S, Math.max(MIN_SLOT_S, value))));
  }
  const total = cleaned.reduce((sum, value) => sum + value, 0);
  if (total <= MAX_CLIP_S) return cleaned;
  // Over-long schedules are scaled down as a whole, so the rhythm survives.
  const scale = MAX_CLIP_S / total;
  return cleaned.map((value) => roundMs(value * scale));
}

/**
 * Build the slot schedule for a record: length, slot count, transitions.
 *
 * Without `slotDurations` the runtime is tiled evenly, which is all a catalog row
 * can support. With it, the schedule follows the given per-slot seconds — that is
 * how a hand-set (or scraped) pacing from the real template is applied.
 */
export function planOf(
  id: PresetId,
  input: {
    slotCount: number | null;
    durationS: number | null;
    slotDurations?: number[] | null;
  },
): Plan {
  const def = presetById(id);
  const custom = sanitizeSlotDurations(input.slotDurations ?? null);
  const rawCount = Math.floor(input.slotCount ?? custom?.length ?? 3);
  const askedCount = Math.min(MAX_PLAN_SLOTS, Math.max(1, Number.isFinite(rawCount) ? rawCount : 3));
  const slotCount = custom ? custom.length : askedCount;
  const customTotal = custom ? custom.reduce((sum, value) => sum + value, 0) : null;
  const rawLength = customTotal ?? input.durationS ?? slotCount * 1.5;
  const durationS = customTotal
    ? Math.min(MAX_CLIP_S, Math.max(MIN_SLOT_S, customTotal))
    : Math.min(MAX_CLIP_S, Math.max(1.5, rawLength));
  // Custom lengths keep their proportions even after the clip is clamped.
  const scale = customTotal ? durationS / customTotal : 1;
  const slotDurations = custom
    ? custom.map((value) => roundMs(value * scale))
    : Array.from({ length: slotCount }, () => roundMs(durationS / slotCount));
  const slotDuration = durationS / slotCount;

  const segments: Segment[] = [];
  let cursor = 0;
  for (let index = 0; index < slotCount; index += 1) {
    const start = cursor;
    const length = slotDurations[index] ?? slotDuration;
    cursor = index === slotCount - 1 ? durationS : Math.min(durationS, start + length);
    const end = cursor;
    const kind = def.transitions[index % def.transitions.length] ?? "cut";
    const transitionIn: Transition | null =
      index === 0 || slotCount === 1
        ? null
        : {
            kind,
            durationS: Math.min(def.maxTransitionS, length * def.transitionShare),
            easing: def.easing,
          };
    segments.push({ index, start, end, transitionIn });
  }

  return {
    preset: def.id,
    presetName: def.name,
    durationS,
    slotDuration,
    slotCount,
    segments,
    custom: custom !== null,
    slotDurations,
  };
}

export interface Located {
  segment: Segment;
  index: number;
  localTime: number;
  /** Progress through the segment, 0 → 1. */
  segmentProgress: number;
  /** Progress through the entry transition, 0 → 1 (1 once settled). */
  transitionProgress: number;
  /** Progress through the whole clip, 0 → 1. */
  progress: number;
}

export function locate(plan: Plan, time: number): Located {
  const t = Math.min(Math.max(0, time), plan.durationS - 1e-3);
  let segment: Segment = plan.segments[0] ?? {
    index: 0,
    start: 0,
    end: plan.durationS,
    transitionIn: null,
  };
  for (const candidate of plan.segments) {
    if (t < candidate.end) {
      segment = candidate;
      break;
    }
  }
  const span = Math.max(1e-6, segment.end - segment.start);
  const localTime = Math.min(span, Math.max(0, t - segment.start));
  const tr = segment.transitionIn;
  const transitionProgress = tr ? clamp01(localTime / Math.max(1e-6, tr.durationS)) : 1;

  return {
    segment,
    index: segment.index,
    localTime,
    segmentProgress: clamp01(localTime / span),
    transitionProgress,
    progress: clamp01(t / plan.durationS),
  };
}

/* ------------------------------------------------------------------- ops */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type DrawOp =
  | { kind: "fill"; color: string; alpha: number }
  | ({ kind: "rect"; color: string; alpha: number } & Rect)
  | ({
      kind: "image";
      slot: number;
      alpha: number;
      clip: Rect | null;
    } & Rect)
  | {
      kind: "text";
      text: string;
      x: number;
      y: number;
      size: number;
      color: string;
      alpha: number;
      weight: number;
      align: "left" | "center" | "right";
      family: "mono" | "display";
    };

export interface Frame {
  ops: DrawOp[];
  meta: {
    preset: PresetId;
    presetName: string;
    index: number;
    slotCount: number;
    localTime: number;
    slotDuration: number;
    durationS: number;
    progress: number;
    transition: { kind: TransitionKind; progress: number } | null;
  };
}

export interface Size {
  width: number;
  height: number;
}

/** Per-slot framing the visitor controls (zoom + pan, in canvas fractions). */
export interface SlotTransform {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface FrameEnv {
  width: number;
  height: number;
  slotCount: number | null;
  durationS: number | null;
  fill: "fill" | "fit";
  /** Natural size per slot, or null when that slot has no photo yet. */
  images: Array<Size | null>;
  presetId: PresetId;
  /** Stable record id — keeps accents and directions reproducible. */
  seed?: string;
  /** Draw the index chip / progress chrome. */
  chrome?: boolean;
  /** Optional per-slot zoom/pan. Pan is clamped so a photo always covers. */
  transforms?: Array<SlotTransform | null | undefined> | null;
  /** Optional per-slot seconds; omitted means "tile the runtime evenly". */
  slotDurations?: number[] | null;
}

interface Pose {
  x: number;
  y: number;
  zoom: number;
}

function poseFor(motion: MotionKind, slot: number, phase: number, seed: number): Pose {
  const dir = (slot + seed) % 2 === 0 ? 1 : -1;
  const p = clamp01(phase);
  // Seed-derived jitter (±1.5%) so two records never move in lockstep, while a
  // single record always renders the same way.
  const jitter = (((seed >>> 5) % 97) / 97 - 0.5) * 0.03;
  const shift = dir * 0.022 + jitter;
  switch (motion) {
    case "push-in":
      return { x: jitter * p, y: 0, zoom: 1 + 0.12 * p };
    case "kenburns":
      return { x: shift * p, y: -0.016 * p, zoom: 1.02 + 0.08 * p };
    case "drift":
      return { x: (dir * 0.03 + jitter) * p, y: 0.012 * Math.sin(p * Math.PI), zoom: 1.04 };
    default:
      return { x: jitter * p, y: 0, zoom: 1 };
  }
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

/**
 * Compose one frame. Pure: same env + time always yields an identical op list,
 * which is what makes both the live preview and the recorded export match.
 */
export function frameAt(env: FrameEnv, time: number): Frame {
  const W = Math.max(2, Math.round(env.width));
  const H = Math.max(2, Math.round(env.height));
  const def = presetById(env.presetId);
  const plan = planOf(env.presetId, {
    slotCount: env.slotCount,
    durationS: env.durationS,
    slotDurations: env.slotDurations,
  });
  const loc = locate(plan, time);
  const seed = hashSeed(env.seed ?? env.presetId);
  const count = plan.slotCount;

  const ops: DrawOp[] = [{ kind: "fill", color: INK, alpha: 1 }];

  const drawSlot = (
    slot: number,
    alpha: number,
    phase: number,
    offsetX = 0,
    zoomBoost = 1,
    clip: Rect | null = null,
  ) => {
    const safeAlpha = clamp01(alpha);
    if (safeAlpha <= 0.002) return;

    const size = env.images[slot] ?? null;
    if (size && size.width > 0 && size.height > 0) {
      const pose = poseFor(def.motion, slot, phase, seed);
      const own = env.transforms?.[slot] ?? null;
      const userZoom = own ? Math.min(3, Math.max(1, own.zoom)) : 1;
      const base =
        env.fill === "fill"
          ? Math.max(W / size.width, H / size.height)
          : Math.min(W / size.width, H / size.height);
      const scale = base * pose.zoom * zoomBoost * userZoom;
      const w = size.width * scale;
      const h = size.height * scale;

      // Pan can only slide inside the photo's own overflow, so a framing tweak
      // can never expose the background — same guarantee the crop tool makes.
      const overflowX = Math.max(0, (w - W) / 2);
      const overflowY = Math.max(0, (h - H) / 2);
      const clampPan = (value: number, limit: number) =>
        Math.min(limit, Math.max(-limit, value));
      const driftX = clampPan(pose.x * W + (own ? own.offsetX * W : 0), overflowX);
      const driftY = clampPan(pose.y * H + (own ? own.offsetY * H : 0), overflowY);

      ops.push({
        kind: "image",
        slot,
        x: (W - w) / 2 + driftX + offsetX,
        y: (H - h) / 2 + driftY,
        w,
        h,
        alpha: safeAlpha,
        clip,
      });
      return;
    }

    // Empty slot: paper card with an explicit label instead of a black hole.
    ops.push({ kind: "rect", x: 0, y: 0, w: W, h: H, color: PAPER, alpha: safeAlpha * 0.94 });
    ops.push({
      kind: "text",
      text: `SLOT ${slot + 1} EMPTY`,
      x: W / 2,
      y: H / 2,
      size: Math.max(12, Math.round(W * 0.045)),
      color: INK,
      alpha: safeAlpha,
      weight: 700,
      align: "center",
      family: "mono",
    });
  };

  const tr = loc.segment.transitionIn;
  const phase = loc.segmentProgress;
  const previous = (loc.index - 1 + count) % count;
  const dir = (loc.index + seed) % 2 === 0 ? 1 : -1;

  if (!tr || loc.index === 0) {
    drawSlot(loc.index, 1, phase);
  } else {
    // Clamped so an overshooting curve can never push geometry off-canvas.
    const p = clamp01(ease(tr.easing, loc.transitionProgress));
    switch (tr.kind) {
      case "cut":
        drawSlot(loc.index, 1, phase);
        break;
      case "crossfade":
        drawSlot(previous, 1 - p, 1);
        drawSlot(loc.index, p, 0);
        break;
      case "slide":
        drawSlot(previous, 1, 1, -dir * p * W);
        drawSlot(loc.index, 1, 0, dir * (1 - p) * W);
        break;
      case "whip":
        drawSlot(previous, 1, 1, -dir * p * W * 1.15, 1 + 0.08 * p);
        drawSlot(loc.index, 1, 0, dir * (1 - p) * W * 1.15, 1.12 - 0.12 * p);
        ops.push({
          kind: "rect",
          x: 0,
          y: H * 0.42,
          w: W,
          h: H * 0.16,
          color: PAPER,
          alpha: 0.2 * Math.sin(Math.PI * p),
        });
        break;
      case "punch":
        drawSlot(previous, 1 - p, 1);
        drawSlot(loc.index, Math.min(1, p * 1.4), 0, 0, 1 + 0.22 * (1 - p));
        break;
      case "wipe": {
        drawSlot(previous, 1, 1);
        drawSlot(loc.index, 1, 0, 0, 1, { x: 0, y: 0, w: W * p, h: H });
        ops.push({
          kind: "rect",
          x: Math.max(0, W * p - 3),
          y: 0,
          w: 6,
          h: H,
          color: def.accent,
          alpha: p > 0.001 && p < 0.999 ? 0.95 : 0,
        });
        break;
      }
      case "flash":
        drawSlot(loc.index, 1, 0);
        ops.push({
          kind: "rect",
          x: 0,
          y: 0,
          w: W,
          h: H,
          color: PAPER,
          alpha: 0.95 * (1 - p) ** 2,
        });
        break;
      default:
        drawSlot(loc.index, 1, phase);
    }
  }

  if (env.chrome !== false) {
    const unit = Math.min(W, H);
    const margin = Math.round(unit * 0.032);
    if (def.chrome === "frame") {
      const thickness = Math.max(4, Math.round(unit * 0.012));
      ops.push({ kind: "rect", x: 0, y: 0, w: W, h: thickness, color: def.accent, alpha: 0.9 });
      ops.push({
        kind: "rect",
        x: 0,
        y: H - thickness,
        w: W,
        h: thickness,
        color: INK,
        alpha: 0.9,
      });
    }

    if (def.chrome === "bars") {
      const barHeight = Math.max(5, Math.round(H * 0.016));
      ops.push({ kind: "rect", x: 0, y: H - barHeight, w: W, h: barHeight, color: INK, alpha: 0.85 });
      ops.push({
        kind: "rect",
        x: 0,
        y: H - barHeight,
        w: W * loc.progress,
        h: barHeight,
        color: def.accent,
        alpha: 1,
      });
    }

    const chipHeight = Math.max(18, Math.round(unit * 0.058));
    const chipWidth = Math.round(chipHeight * 2.15);
    ops.push({
      kind: "rect",
      x: margin,
      y: margin,
      w: chipWidth,
      h: chipHeight,
      color: def.accent,
      alpha: 1,
    });
    ops.push({
      kind: "text",
      text: `${pad(loc.index + 1)}/${pad(count)}`,
      x: margin + chipWidth / 2,
      y: margin + chipHeight / 2,
      size: Math.max(10, Math.round(chipHeight * 0.52)),
      color: INK,
      alpha: 1,
      weight: 700,
      align: "center",
      family: "mono",
    });

    const tagText = "OWN RENDER";
    const tagSize = Math.max(9, Math.round(unit * 0.024));
    const tagWidth = Math.round(tagSize * 5.9);
    const tagHeight = Math.round(tagSize * 1.9);
    ops.push({
      kind: "rect",
      x: W - margin - tagWidth,
      y: margin,
      w: tagWidth,
      h: tagHeight,
      color: PAPER,
      alpha: 0.92,
    });
    ops.push({
      kind: "text",
      text: tagText,
      x: W - margin - tagWidth / 2,
      y: margin + tagHeight / 2,
      size: tagSize,
      color: INK,
      alpha: 0.9,
      weight: 700,
      align: "center",
      family: "mono",
    });
  }

  return {
    ops,
    meta: {
      preset: def.id,
      presetName: def.name,
      index: loc.index,
      slotCount: count,
      localTime: loc.localTime,
      slotDuration: plan.slotDuration,
      durationS: plan.durationS,
      progress: loc.progress,
      transition: tr ? { kind: tr.kind, progress: loc.transitionProgress } : null,
    },
  };
}

/** Transition kinds a plan actually uses, in order of first appearance. */
export function transitionLabel(plan: Plan): string {
  const kinds = Array.from(
    new Set(
      plan.segments
        .map((segment) => segment.transitionIn?.kind)
        .filter((kind): kind is TransitionKind => Boolean(kind)),
    ),
  );
  return kinds.length > 0 ? kinds.join(" / ") : "satu slot, tanpa potongan";
}

/** Describe a plan in one line — used by the workbench summary. */
export function describePlan(plan: Plan): string {
  return `${plan.slotCount} slot · ${plan.durationS.toFixed(1)}s · ${transitionLabel(plan)}`;
}
