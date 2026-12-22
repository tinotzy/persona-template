#!/usr/bin/env node
/**
 * Checks for the Persona Render Engine (lib/render/engine.ts).
 * Run with: node --experimental-strip-types scripts/check-render.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  BITS_PER_PIXEL,
  HEAVY_EXPORT_BYTES,
  bitrateFor,
  describeExportBudget,
  estimateExportBytes,
  formatBytes,
  isHeavyExport,
  megabitsPerSecond,
} from "../lib/editor/export-budget.ts";
import {
  HISTORY_LIMIT,
  droppedSnapshots,
  emptyHistory,
  pushSnapshot,
  redoSnapshot,
  undoSnapshot,
  urlsInUse,
  urlsToRevoke,
} from "../lib/editor/slot-history.ts";

const engine = await import("../lib/render/engine.ts");
const {
  PRESETS,
  frameAt,
  planOf,
  locate,
  ease,
  presetFor,
  presetById,
  hashSeed,
  describePlan,
  sanitizeSlotDurations,
  MIN_SLOT_S,
  MAX_SLOT_S,
  MAX_CLIP_S,
  MAX_PLAN_SLOTS,
} = engine;

let checks = 0;
const ok = (name, fn) => {
  fn();
  checks += 1;
  console.log(`  ok  ${name}`);
};

const baseEnv = {
  width: 720,
  height: 1280,
  slotCount: 3,
  durationS: 6,
  fill: "fill",
  images: [
    { width: 1200, height: 1600 },
    { width: 1600, height: 1200 },
    { width: 1080, height: 1080 },
  ],
  presetId: "slab-cut",
  seed: "166",
};

const imageOps = (frame) => frame.ops.filter((op) => op.kind === "image");

/* 1 — the schedule tiles the whole clip with no gaps or overlaps */
ok("plan tiles the clip without gaps", () => {
  for (const preset of PRESETS) {
    for (const slotCount of [1, 2, 3, 5, 8, 12]) {
      const plan = planOf(preset.id, { slotCount, durationS: 9.4 });
      assert.equal(plan.segments.length, slotCount);
      assert.equal(plan.segments[0].start, 0);
      assert.ok(Math.abs(plan.segments.at(-1).end - 9.4) < 1e-9);
      for (let i = 1; i < plan.segments.length; i += 1) {
        assert.ok(Math.abs(plan.segments[i].start - plan.segments[i - 1].end) < 1e-9);
      }
      for (const segment of plan.segments) {
        assert.ok(segment.end > segment.start);
        const tr = segment.transitionIn;
        if (tr) assert.ok(tr.durationS > 0 && tr.durationS <= segment.end - segment.start);
      }
      assert.equal(plan.segments[0].transitionIn, null);
    }
  }
});

/* 2 — easing is monotonic, anchored and clamped */
ok("easing curves are monotonic and anchored", () => {
  for (const kind of ["linear", "ease-out-cubic", "ease-in-out"]) {
    assert.ok(Math.abs(ease(kind, 0)) < 1e-9);
    assert.ok(Math.abs(ease(kind, 1) - 1) < 1e-9);
    let last = -Infinity;
    for (let step = 0; step <= 20; step += 1) {
      const value = ease(kind, step / 20);
      assert.ok(value >= last - 1e-9, `${kind} dipped at ${step / 20}`);
      last = value;
    }
    assert.ok(Math.abs(ease(kind, -3)) < 1e-9);
    assert.ok(Math.abs(ease(kind, 4) - 1) < 1e-9);
  }

  // out-back is allowed to overshoot, but must still land on 1 and stay sane
  assert.ok(Math.abs(ease("ease-out-back", 1) - 1) < 1e-9);
  const peak = Math.max(...Array.from({ length: 101 }, (_, i) => ease("ease-out-back", i / 100)));
  assert.ok(peak > 1 && peak < 1.15, `overshoot peak ${peak}`);
});

/* 3 — preset selection is stable and spread across the catalog */
ok("presetFor is deterministic and spreads presets", () => {
  const counts = new Map();
  for (let id = 1; id <= 500; id += 1) {
    const first = presetFor(String(id), 3);
    assert.equal(first, presetFor(String(id), 3));
    assert.ok(PRESETS.some((preset) => preset.id === first));
    counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  assert.ok(counts.size >= 3, `only ${counts.size} presets used`);
  assert.equal(presetFor("1", 1), "flash-sheet");
  assert.equal(presetFor("1", 9), "whip-reel");
});

/* 4 — same env + time always composes the same frame */
ok("frames are byte-stable for the same input", () => {
  for (const preset of PRESETS) {
    for (const time of [0, 0.37, 1.9, 4.4, 5.99]) {
      const env = { ...baseEnv, presetId: preset.id };
      assert.deepEqual(frameAt(env, time), frameAt(env, time));
    }
  }
});

/* 5 — every op stays finite, inside the canvas, with valid alpha */
ok("ops are finite and inside the canvas", () => {
  for (const preset of PRESETS) {
    for (let step = 0; step < 40; step += 1) {
      const frame = frameAt({ ...baseEnv, presetId: preset.id }, (step / 40) * 6);
      for (const op of frame.ops) {
        for (const key of ["x", "y", "w", "h", "alpha", "size"]) {
          if (key in op) assert.ok(Number.isFinite(op[key]), `${preset.id} ${key}`);
        }
        assert.ok(op.alpha >= 0 && op.alpha <= 1, `${preset.id} alpha ${op.alpha}`);
        if (op.kind === "image") {
          assert.ok(op.w > 0 && op.h > 0);
          if (op.clip) {
            assert.ok(op.clip.x >= 0 && op.clip.w <= 720 + 1e-6);
            assert.ok(op.clip.y >= 0 && op.clip.h <= 1280 + 1e-6);
          }
        }
      }
      // The photo layer must always cover the portrait canvas in fill mode.
      const painted = imageOps(frame);
      assert.ok(painted.length >= 1, `${preset.id} painted no photo at step ${step}`);
      const covers = (op) =>
        op.x <= 0.001 &&
        op.y <= 0.001 &&
        op.x + op.w >= 720 - 0.001 &&
        op.y + op.h >= 1280 - 0.001;
      const opaque = painted.some((op) => op.alpha >= 0.99 && covers(op));
      const composited = painted
        .filter(covers)
        .reduce((sum, op) => sum + op.alpha, 0);
      assert.ok(
        opaque || composited >= 0.99,
        `${preset.id} left a gap at step ${step} (alpha ${composited})`,
      );
    }
  }
});

/* 6 — each transition kind actually does its thing */
ok("transitions behave as named", () => {
  // crossfade: two layers mid-transition, alphas summing to ~1
  const crossPlan = planOf("wipe-strip", { slotCount: 3, durationS: 6 });
  const crossSeg = crossPlan.segments[1];
  const crossMid = crossSeg.start + crossSeg.transitionIn.durationS * 0.5;
  const crossFrame = frameAt({ ...baseEnv, presetId: "wipe-strip" }, crossMid);
  const alphas = imageOps(crossFrame).map((op) => op.alpha);
  assert.equal(crossSeg.transitionIn.kind, "crossfade");
  assert.equal(alphas.length, 2, "crossfade should stack exactly two photos");
  assert.ok(Math.abs(alphas[0] + alphas[1] - 1) < 0.02);

  // cut: exactly one photo on screen, fully opaque
  const cutFrame = frameAt({ ...baseEnv, presetId: "slab-cut" }, 4.2);
  assert.equal(imageOps(cutFrame).length, 1);
  assert.equal(imageOps(cutFrame)[0].alpha, 1);
  assert.equal(planOf("slab-cut", { slotCount: 3, durationS: 6 }).segments[2].transitionIn.kind, "cut");

  // wipe: the clip window grows across the transition (slot 3 = second wipe)
  const wipePlan = planOf("wipe-strip", { slotCount: 4, durationS: 8 });
  const tr = wipePlan.segments[2].transitionIn;
  assert.equal(tr.kind, "wipe");
  const widths = [0.2, 0.5, 0.9].map((share) => {
    const frame = frameAt(
      { ...baseEnv, slotCount: 4, durationS: 8, presetId: "wipe-strip" },
      wipePlan.segments[2].start + tr.durationS * share,
    );
    const clipped = imageOps(frame).filter((op) => op.clip);
    assert.equal(clipped.length, 1, "wipe needs exactly one clipped layer");
    return clipped[0].clip.w;
  });
  assert.ok(widths[0] < widths[1] && widths[1] < widths[2], `wipe widths ${widths}`);

  // flash: paper overlay decays to nothing (slot 3 = the flash in the cycle)
  const flashPlan = planOf("flash-sheet", { slotCount: 3, durationS: 6 });
  const flashTr = flashPlan.segments[2].transitionIn;
  assert.equal(flashTr.kind, "flash");
  const at = (share) =>
    frameAt(
      { ...baseEnv, presetId: "flash-sheet" },
      flashPlan.segments[2].start + flashTr.durationS * share,
    )
      .ops.filter(
        (op) => op.kind === "rect" && op.color === engine.PAPER && op.w === 720 && op.h === 1280,
      )
      .reduce((max, op) => Math.max(max, op.alpha), 0);
  assert.ok(at(0.05) > at(0.5), "flash should fade out");
  assert.ok(at(0.9) < 0.05);
});

/* 7 — empty slots degrade to an explicit card, never a black hole */
ok("empty slots are labelled, not silent", () => {
  const env = { ...baseEnv, images: [null, null, null] };
  const frame = frameAt(env, 1.2);
  assert.equal(imageOps(frame).length, 0);
  const texts = frame.ops.filter((op) => op.kind === "text").map((op) => op.text);
  assert.ok(
    texts.some((text) => /^SLOT \d EMPTY$/.test(text)),
    `labels: ${texts.join(", ")}`,
  );
  const card = frame.ops.find((op) => op.kind === "rect" && op.w === 720 && op.h === 1280);
  assert.ok(card, "missing empty-slot card");
});

/* 8 — locate clamps out-of-range times and hits segment boundaries */
ok("locate clamps and respects boundaries", () => {
  const plan = planOf("whip-reel", { slotCount: 4, durationS: 8 });
  assert.equal(locate(plan, -5).index, 0);
  assert.equal(locate(plan, -5).progress, 0);
  assert.equal(locate(plan, 999).index, 3);
  assert.ok(locate(plan, 999).progress > 0.99);
  assert.equal(locate(plan, 2.0).index, 1);
  assert.equal(locate(plan, 1.999).index, 0);
  assert.equal(locate(plan, 6.5).index, 3);
});

/* 9 — awkward records still render, cheaply */
ok("edge-case records still render", () => {
  const cases = [
    { slotCount: 1, durationS: 2 },
    { slotCount: 12, durationS: 1.5 },
    { slotCount: null, durationS: null },
    { slotCount: 0, durationS: 0 },
    { slotCount: 3, durationS: 45 },
  ];
  for (const preset of PRESETS) {
    for (const item of cases) {
      const plan = planOf(preset.id, item);
      assert.ok(plan.durationS >= 1.5 && plan.durationS <= 60);
      assert.ok(plan.slotCount >= 1 && plan.slotCount <= 24);
      const frame = frameAt({ ...baseEnv, ...item, presetId: preset.id }, plan.durationS / 2);
      assert.ok(frame.ops.length > 0);
      assert.ok(frame.ops.length < 60, `${preset.id} produced ${frame.ops.length} ops`);
      assert.equal(describePlan(plan).startsWith(`${plan.slotCount} slot ·`), true);
    }
  }
});

/* 10 — chrome can be switched off, and seeds change the look */
ok("chrome toggle and seed variation", () => {
  const withChrome = frameAt(baseEnv, 2.4);
  const without = frameAt({ ...baseEnv, chrome: false }, 2.4);
  assert.ok(withChrome.ops.length > without.ops.length);
  assert.equal(
    without.ops.some((op) => op.kind === "text" && op.text === "OWN RENDER"),
    false,
  );

  const differs = [1.2, 2.4, 3.7, 4.6].some((time) => {
    const a = frameAt({ ...baseEnv, seed: "alpha", presetId: "whip-reel" }, time);
    const b = frameAt({ ...baseEnv, seed: "beta", presetId: "whip-reel" }, time);
    return JSON.stringify(a.ops) !== JSON.stringify(b.ops);
  });
  assert.ok(differs, "seed should change motion directions");
  assert.ok(hashSeed("166") === hashSeed("166"));
  assert.equal(presetById("slab-cut").chrome, "bars");
  assert.equal(presetById("nope").id, "slab-cut");
});

/* 11 — per-slot framing: zoom grows the photo, pan stays inside the overflow */
ok("crop/zoom transforms keep the frame covered", () => {
  const plain = frameAt({ ...baseEnv, chrome: false }, 1.2);
  const zoomed = frameAt(
    {
      ...baseEnv,
      chrome: false,
      transforms: [
        { zoom: 2, offsetX: -0.9, offsetY: -0.9 },
        null,
        null,
      ],
    },
    1.2,
  );
  const base = imageOps(plain).find((op) => op.slot === 0);
  const big = imageOps(zoomed).find((op) => op.slot === 0);
  assert.ok(big.w > base.w * 1.5, `zoom did not grow the photo (${base.w} → ${big.w})`);
  assert.ok(big.x < base.x, "pan should push the photo left within its overflow");

  // however hard the visitor drags, the canvas stays covered
  for (const offsetX of [-5, -0.6, 0, 0.6, 5]) {
    for (const offsetY of [-5, -0.6, 0, 0.6, 5]) {
      for (const zoom of [1, 1.4, 3]) {
        for (const time of [0.4, 1.2, 2.9, 5.1]) {
          const frame = frameAt(
            {
              ...baseEnv,
              chrome: false,
              transforms: [{ zoom, offsetX, offsetY }, { zoom, offsetX, offsetY }, { zoom, offsetX, offsetY }],
            },
            time,
          );
          const painted = imageOps(frame);
          const composited = painted
            .filter(
              (op) =>
                op.x <= 0.001 &&
                op.y <= 0.001 &&
                op.x + op.w >= 720 - 0.001 &&
                op.y + op.h >= 1280 - 0.001,
            )
            .reduce((sum, op) => sum + op.alpha, 0);
          assert.ok(composited >= 0.99, `gap at zoom ${zoom} offset ${offsetX}/${offsetY}`);
        }
      }
    }
  }
});

ok("custom pacing follows per-slot seconds exactly", () => {
  const plan = planOf("slab-cut", {
    slotCount: 3,
    durationS: 9,
    slotDurations: [1, 5, 3],
  });
  assert.equal(plan.custom, true);
  assert.deepEqual(plan.slotDurations, [1, 5, 3]);
  assert.equal(plan.durationS, 9);
  assert.equal(plan.slotCount, 3);
  assert.deepEqual(
    plan.segments.map((segment) => [segment.start, segment.end]),
    [
      [0, 1],
      [1, 6],
      [6, 9],
    ],
  );
  // No gaps, no overlaps, and the last segment lands on the clip end.
  for (let index = 1; index < plan.segments.length; index += 1) {
    assert.equal(plan.segments[index].start, plan.segments[index - 1].end);
  }
  assert.equal(plan.segments.at(-1).end, plan.durationS);

  // locate() must not fall back to even tiling.
  assert.equal(locate(plan, 0.5).index, 0);
  assert.equal(locate(plan, 1.2).index, 1);
  assert.equal(locate(plan, 5.9).index, 1);
  assert.equal(locate(plan, 6.1).index, 2);
  assert.equal(locate(plan, 8.9).index, 2);
});

ok("pacing input is clamped, scaled and validated", () => {
  // Out-of-range values are clamped per slot.
  const clamped = planOf("slab-cut", {
    slotCount: 2,
    durationS: 4,
    slotDurations: [0.01, 99],
  });
  assert.equal(clamped.slotDurations[0], MIN_SLOT_S);
  assert.equal(clamped.slotDurations[1], MAX_SLOT_S);
  assert.ok(Math.abs(clamped.durationS - (MIN_SLOT_S + MAX_SLOT_S)) < 1e-9);

  // Proportions survive the cap.
  const scaled = planOf("slab-cut", { slotCount: 3, durationS: 90, slotDurations: [30, 30, 30] });
  assert.equal(scaled.durationS, MAX_CLIP_S);
  for (const value of scaled.slotDurations) assert.ok(Math.abs(value - MAX_CLIP_S / 3) < 0.002);

  // Anything unusable falls back to even tiling instead of a broken schedule.
  for (const bad of [[], null, undefined, [1, Number.NaN, 2], [1, -2], [1, 0]]) {
    const plan = planOf("slab-cut", { slotCount: 3, durationS: 9, slotDurations: bad });
    assert.equal(plan.custom, false, `expected even tiling for ${JSON.stringify(bad)}`);
    assert.equal(plan.slotDurations.length, 3);
    for (const value of plan.slotDurations) assert.ok(Math.abs(value - 3) < 0.002);
  }
  assert.equal(sanitizeSlotDurations(Array.from({ length: MAX_PLAN_SLOTS + 1 }, () => 1)), null);

  // A pacing list decides the slot count, not the catalog's stale value.
  const longer = planOf("slab-cut", {
    slotCount: 2,
    durationS: 4,
    slotDurations: [1, 1, 1, 1],
  });
  assert.equal(longer.slotCount, 4);
  assert.equal(longer.durationS, 4);

  // Transitions scale with the slot they enter, so a short slot does not get a long blend.
  const uneven = planOf("whip-reel", { slotCount: 2, durationS: 4, slotDurations: [3.5, 0.5] });
  const first = uneven.segments[0].transitionIn;
  const second = uneven.segments[1].transitionIn;
  assert.equal(first, null, "the opening segment has no entry transition");
  assert.ok(second, "the second segment must enter with a transition");
  assert.ok(Math.abs(second.durationS - 0.5 * 0.3) < 1e-9, "0.5s slot gets a 0.15s blend");

  // The same slot at even pacing would get the preset's much longer blend.
  const evenSlice = planOf("whip-reel", { slotCount: 2, durationS: 4 });
  assert.ok(evenSlice.segments[1].transitionIn.durationS > second.durationS);
});

ok("frames follow the custom schedule, not even tiling", () => {
  const env = {
    ...baseEnv,
    durationS: 9,
    slotDurations: [1, 5, 3],
  };
  // Even tiling would put all three of these inside slot 0 (0–3s).
  assert.equal(frameAt(env, 0.5).meta.index, 0);
  assert.equal(frameAt(env, 1.5).meta.index, 1);
  assert.equal(frameAt(env, 4.0).meta.index, 1);
  assert.equal(frameAt(env, 7.0).meta.index, 2);

  // The opening image op must belong to that slot, not to slot 0 every time.
  const late = frameAt(env, 7.0);
  assert.equal(late.meta.durationS, 9);
  assert.ok(late.ops.some((op) => op.kind === "image" && op.slot === 2));

  // Without the field the schedule stays even and the frames stay reproducible.
  const even = frameAt({ ...baseEnv, durationS: 9 }, 1.5);
  assert.equal(even.meta.index, 0);
  assert.deepEqual(frameAt({ ...baseEnv, durationS: 9 }, 1.5), even);
});

ok("the slot ceiling is shared, so wide templates keep every slot", () => {
  assert.equal(MAX_PLAN_SLOTS, 30);

  // #267 publishes 15 slots and #38 publishes 27; both must survive planning.
  for (const count of [15, 27]) {
    const wide = planOf("slab-cut", { slotCount: count, durationS: 40.2 });
    assert.equal(wide.slotCount, count);
    assert.equal(wide.segments.length, count);
    assert.equal(wide.slotDurations.length, count);
    const last = wide.segments[count - 1];
    assert.equal(locate(wide, last.start + 0.01).index, count - 1, `${count} slots must all be reachable`);
  }

  // Past the ceiling it clamps rather than throwing.
  assert.equal(planOf("slab-cut", { slotCount: 99, durationS: 10 }).slotCount, MAX_PLAN_SLOTS);

  // A 27-entry pacing list is legitimate input, not a reason to fall back.
  const paced = planOf("slab-cut", {
    slotCount: 27,
    durationS: 27,
    slotDurations: Array.from({ length: 27 }, () => 1),
  });
  assert.equal(paced.custom, true);
  assert.equal(paced.slotCount, 27);

  // The workbench must not reintroduce a local cap below the engine's.
  const source = readFileSync(new URL("../components/templates/template-editor.tsx", import.meta.url), "utf8");
  assert.ok(!/const MAX_SLOTS = \d+/.test(source), "the workbench must not define its own slot cap");
  assert.ok(source.includes("MAX_PLAN_SLOTS"), "the workbench uses the engine ceiling");
});

ok("the export budget matches what the recorder actually asks for", () => {

  // The recorder used to inline this expression; it now calls bitrateFor, so the
  // number shown to the visitor and the number requested from MediaRecorder agree.
  assert.equal(bitrateFor({ width: 1080, height: 1920, fps: 30 }), Math.round(1080 * 1920 * 30 * BITS_PER_PIXEL));
  assert.equal(bitrateFor({ width: 720, height: 1280, fps: 60 }), Math.round(720 * 1280 * 60 * BITS_PER_PIXEL));

  // 1080×1920 at 30 fps ≈ 5.6 Mbps, so a 42 s clip lands near 29 MB.
  const spec = { width: 1080, height: 1920, fps: 30 };
  assert.equal(megabitsPerSecond(spec), 5.6);
  const bytes = estimateExportBytes(spec, 42);
  assert.equal(bytes, Math.round((bitrateFor(spec) / 8) * 42));
  assert.ok(Math.abs(bytes / 1_000_000 - 29.4) < 0.2, `expected ≈29 MB, got ${bytes / 1_000_000}`);
  assert.equal(formatBytes(bytes), "29 MB");

  // Doubling the frame rate doubles the bill; halving it halves it.
  assert.equal(estimateExportBytes({ ...spec, fps: 60 }, 42), estimateExportBytes(spec, 42) * 2);

  // Degenerate input never becomes a negative or Infinite promise.
  for (const seconds of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(estimateExportBytes(spec, seconds), 0, `seconds ${seconds}`);
  }
  assert.equal(bitrateFor({ width: Number.NaN, height: 1920, fps: 30 }), 0);

  // A phone-hostile export is flagged, a normal one is not.
  assert.equal(isHeavyExport(spec, 42), false);
  assert.equal(isHeavyExport({ ...spec, fps: 60 }, 120), true);
  assert.ok(estimateExportBytes({ ...spec, fps: 60 }, 120) > HEAVY_EXPORT_BYTES);
});

ok("the export figure reads like a size, not a raw byte count", () => {

  assert.equal(formatBytes(0), "—");
  assert.equal(formatBytes(-1), "—");
  assert.equal(formatBytes(820), "820 B");
  assert.equal(formatBytes(35_100_000), "35 MB");
  assert.equal(formatBytes(3_400_000), "3.4 MB");
  assert.equal(formatBytes(1_200_000_000), "1.2 GB");

  // With no photos there is nothing to estimate, and the line says so instead of
  // printing "0 MB".
  assert.equal(describeExportBudget({ width: 1080, height: 1920, fps: 30 }, 0), "Pilih foto dulu buat lihat perkiraan ukuran file.");
  const line = describeExportBudget({ width: 1080, height: 1920, fps: 30 }, 42);
  assert.match(line, /^≈ 29 MB · 5\.6 Mbps · 1080×1920$/);
});

ok("undoing a slot change never frees a URL that is back on screen", () => {
  const photo = (url) => ({ url });

  // Removing one photo: the snapshot owns it, so it must be freed only once the undo
  // window closes and the photo is not back in the slots.
  const before = [photo("blob:a"), photo("blob:b"), photo("blob:c")];
  const afterRemove = [photo("blob:a"), undefined, photo("blob:c")];
  assert.deepEqual(urlsToRevoke(before, afterRemove), ["blob:b"]);
  // After an undo the slot is filled again, so nothing may be freed.
  assert.deepEqual(urlsToRevoke(before, before), []);

  // Clearing every slot frees every URL, in order, once each.
  assert.deepEqual(urlsToRevoke(before, []), ["blob:a", "blob:b", "blob:c"]);

  // The same photo in two slots must not be freed while one of them still holds it.
  const twice = [photo("blob:a"), photo("blob:a")];
  assert.deepEqual(urlsToRevoke(twice, [undefined, photo("blob:a")]), []);
  // ...and duplicated URLs are reported once, not twice.
  assert.deepEqual(urlsToRevoke(twice, []), ["blob:a"]);

  // Junk in, nothing out — a revoked URL must never be produced from a missing slot.
  assert.deepEqual(urlsToRevoke(null, before), []);
  assert.deepEqual(urlsToRevoke([], before), []);
  assert.deepEqual(urlsToRevoke(before, null), ["blob:a", "blob:b", "blob:c"]);
  assert.deepEqual(urlsToRevoke([undefined, { url: "" }], []), []);

  // A 27-slot template keeps the same guarantee at scale.
  const wide = Array.from({ length: 27 }, (_, index) => photo(`blob:${index}`));
  const cleared = wide.map(() => undefined);
  assert.equal(urlsToRevoke(wide, cleared).length, 27);
});

ok("the slot history is bounded, and a new edit invalidates the redo branch", () => {
  let state = emptyHistory();
  assert.deepEqual(state, { past: [], future: [] });

  // Three edits, three restore points, newest last.
  for (const label of ["a", "b", "c"]) state = pushSnapshot(state, label, 8);
  assert.deepEqual(state.past, ["a", "b", "c"]);

  // Undo walks back one step and parks what is on screen as the redo target.
  const step = undoSnapshot(state, "d");
  assert.ok(step);
  assert.equal(step.restored, "c");
  assert.deepEqual(step.state.past, ["a", "b"]);
  assert.deepEqual(step.state.future, ["d"]);

  // A fresh edit after an undo drops that redo branch entirely.
  const afterEdit = pushSnapshot(step.state, "c2", 8);
  assert.deepEqual(afterEdit.future, []);
  assert.deepEqual(afterEdit.past, ["a", "b", "c2"]);

  // The cap keeps the newest entries and reports the ones it let go, so their blob URLs
  // can be freed instead of leaking.
  let capped = emptyHistory();
  for (let index = 0; index < HISTORY_LIMIT + 3; index += 1) {
    const before = capped;
    capped = pushSnapshot(capped, `s${index}`, HISTORY_LIMIT);
    if (index >= HISTORY_LIMIT) {
      assert.deepEqual(droppedSnapshots(before, capped), [`s${index - HISTORY_LIMIT}`]);
    }
  }
  assert.equal(capped.past.length, HISTORY_LIMIT);
  assert.equal(capped.past[0], `s3`);
  assert.equal(capped.past.at(-1), `s${HISTORY_LIMIT + 2}`);
});

ok("undo and redo stop at the ends instead of wrapping", () => {
  const state = emptyHistory();
  assert.equal(undoSnapshot(state, "now"), null, "nothing to undo on an empty history");
  assert.equal(redoSnapshot(state, "now"), null, "nothing to redo either");

  const one = pushSnapshot(state, "before", 8);
  const undone = undoSnapshot(one, "now");
  assert.deepEqual(undone.state.past, []);
  assert.deepEqual(undone.state.future, ["now"], "undo parks what was on screen");

  const redone = redoSnapshot(undone.state, "before");
  assert.equal(redone.restored, "now", "redo restores what undo parked");
  assert.deepEqual(redone.state.past, ["before"]);
  assert.deepEqual(redone.state.future, []);
  assert.equal(redoSnapshot(redone.state, "now"), null, "redo stops after the last parked state");

  // Round trip: undo -> redo -> undo lands on the same state twice.
  const back = undoSnapshot(redone.state, "now");
  assert.equal(back.restored, "before");
});

ok("history keeps a URL alive while any snapshot still refers to it", () => {
  const a = [{ url: "blob:a" }];
  const b = [{ url: "blob:b" }, undefined];

  // Nothing on screen, but both snapshots are still in the history.
  assert.deepEqual([...urlsInUse([], [a, b])].sort(), ["blob:a", "blob:b"]);
  // What is on screen counts too, and duplicates collapse.
  assert.deepEqual([...urlsInUse([...a, ...a], [a])], ["blob:a"]);
  // Once the snapshots are gone, nothing is in use — which is when the caller may free.
  assert.equal(urlsInUse([], []).size, 0);

  // A real sequence: two photos removed, one undo, then the branch is dropped.
  let history = emptyHistory();
  history = pushSnapshot(history, [a[0]], 8);
  history = pushSnapshot(history, [], 8);
  assert.equal(urlsInUse([], history.past).size, 1, "only the last snapshot still holds one");

  const step = undoSnapshot(history, []);
  assert.equal(step.restored.length, 0);
  // The entry that left the history holds no photos, so nothing may be freed for it.
  for (const snapshot of droppedSnapshots(history, step.state)) {
    assert.equal(urlsToRevoke(snapshot, [...step.state.past, ...step.state.future].flat()).length, 0);
  }
});

ok("what an undo hands back is still in use, so its blob is not freed", () => {
  const a = [{ url: "blob:a" }];
  const b = [{ url: "blob:b" }];
  const c = [{ url: "blob:c" }];

  let history = emptyHistory();
  history = pushSnapshot(history, a, 8);
  history = pushSnapshot(history, b, 8);

  const step = undoSnapshot(history, c);
  assert.ok(step);
  const remaining = [...step.state.past, ...step.state.future];
  const inUse = urlsInUse(step.restored, remaining);

  // The restored slot came off the history, so it is only referenced by the snapshot
  // being restored — the trap this helper's `current` argument exists for.
  assert.ok(inUse.has("blob:b"), "the slot coming back on screen must count as in use");
  assert.deepEqual([...urlsInUse(c, remaining)].sort(), ["blob:a", "blob:c"],
    "asking with the outgoing slots instead would miss blob:b and free it");

  // And the same after redo.
  const again = redoSnapshot(step.state, step.restored);
  assert.ok(again);
  const redone = urlsInUse(again.restored, [...again.state.past, ...again.state.future]);
  assert.ok(redone.has("blob:c"), "redo must keep the slot it restores alive too");
});

console.log(`\n${checks} groups passed`);
