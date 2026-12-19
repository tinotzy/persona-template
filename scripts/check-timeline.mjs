#!/usr/bin/env node
/**
 * Sanity checks for the workbench maths (lib/editor/timeline.ts).
 * Run with: node --experimental-strip-types scripts/check-timeline.mjs
 */
import assert from "node:assert/strict";

const mod = await import("../lib/editor/timeline.ts");
const { aspectOf, clampAspect, canvasSize, clipLengthOf, resolveFrame, sizeForShortEdge } = mod;

let checks = 0;
const ok = (name, fn) => {
  fn();
  checks += 1;
  console.log(`  ok  ${name}`);
};

ok("aspect prefers real dimensions", () => {
  assert.equal(aspectOf(1080, 1920, "1:1"), 1080 / 1920);
  assert.equal(aspectOf(null, null, "4:5"), 4 / 5);
  assert.equal(aspectOf(null, null, null), 9 / 16);
  assert.equal(aspectOf(null, null, "bogus"), 9 / 16);
});

ok("clampAspect keeps drawable bounds", () => {
  assert.equal(clampAspect(10), 3);
  assert.equal(clampAspect(0.05), 0.3);
  assert.equal(clampAspect(Number.NaN), 9 / 16);
});

ok("canvasSize is even and capped", () => {
  const portrait = canvasSize(9 / 16);
  assert.equal(portrait.height, 1280);
  assert.equal(portrait.width % 2, 0);
  assert.ok(portrait.width < portrait.height);
  const wide = canvasSize(16 / 9);
  assert.equal(wide.width, 1280);
  assert.equal(wide.height % 2, 0);
});

ok("clip length follows the published runtime", () => {
  assert.equal(clipLengthOf(40.183, 11), 40.183);
  assert.equal(clipLengthOf(null, 3), 4.5);
  assert.equal(clipLengthOf(0.2, 3), 2, "clamped to a 2s floor");
  assert.equal(clipLengthOf(999, 3), 60, "clamped to a 60s ceiling");
});

ok("slot boundaries land on the right frame", () => {
  const clip = 24;
  const slots = 3;
  assert.equal(resolveFrame(0, clip, slots).index, 0);
  assert.equal(resolveFrame(7.9, clip, slots).index, 0);
  assert.equal(resolveFrame(8.1, clip, slots).index, 1);
  assert.equal(resolveFrame(16.1, clip, slots).index, 2);
  assert.equal(resolveFrame(23.99, clip, slots).index, 2);
});

ok("cross-fade only fires near the boundary", () => {
  const clip = 24;
  const slots = 3;
  const slot = clip / slots; // 8s
  const fade = Math.min(0.55, slot * 0.3);

  const mid = resolveFrame(slot * 0.5, clip, slots);
  assert.equal(mid.nextIndex, null);
  assert.equal(mid.nextAlpha, 0);

  const nearEnd = resolveFrame(slot - fade / 2, clip, slots);
  assert.equal(nearEnd.nextIndex, 1);
  assert.ok(nearEnd.nextAlpha > 0.4 && nearEnd.nextAlpha < 0.6);

  const atEnd = resolveFrame(slot - 0.0001, clip, slots);
  assert.equal(atEnd.nextIndex, 1);
  assert.ok(atEnd.nextAlpha > 0.999);
});

ok("last slot fades back to the first (loop)", () => {
  const clip = 24;
  const slots = 3;
  const slot = clip / slots;
  const fade = Math.min(0.55, slot * 0.3);
  const tail = resolveFrame(clip - 0.001, clip, slots);
  assert.equal(tail.index, 2);
  assert.equal(tail.nextIndex, 0);
  assert.ok(tail.nextAlpha > 0.99);
  assert.ok(clip - 0.001 > clip - fade);
});

ok("time outside the clip is clamped, never negative", () => {
  const early = resolveFrame(-5, 10, 4);
  assert.equal(early.index, 0);
  assert.equal(early.progress, 0);
  const late = resolveFrame(50, 10, 4);
  assert.equal(late.index, 3);
  assert.ok(late.progress < 1);
});

ok("progress stays inside 0..1 for every sampled frame", () => {
  for (let t = 0; t <= 40; t += 0.37) {
    const frame = resolveFrame(t, 40, 11);
    assert.ok(frame.progress >= 0 && frame.progress < 1, `progress at ${t}`);
    assert.ok(frame.index >= 0 && frame.index < 11, `index at ${t}`);
    assert.ok(frame.nextAlpha >= 0 && frame.nextAlpha <= 1, `alpha at ${t}`);
  }
});

/* 10 — export qualities keep the short edge and stay even */
ok("export sizes match 720p / 1080p for every ratio", () => {
  const portrait = sizeForShortEdge(9 / 16, 720);
  assert.deepEqual(portrait, { width: 720, height: 1280 });
  const landscape = sizeForShortEdge(16 / 9, 1080);
  assert.deepEqual(landscape, { width: 1920, height: 1080 });
  const square = sizeForShortEdge(1, 1080);
  assert.deepEqual(square, { width: 1080, height: 1080 });
  for (const aspect of [0.5, 0.5625, 1, 1.77, 2.4]) {
    for (const edge of [720, 1080, 2160]) {
      const { width, height } = sizeForShortEdge(aspect, edge);
      assert.equal(width % 2, 0);
      assert.equal(height % 2, 0);
      assert.equal(Math.min(width, height), edge);
    }
  }
  const clamped = sizeForShortEdge(0, 720);
  assert.equal(Math.min(clamped.width, clamped.height), 720);
});

console.log(`\n${checks} groups passed`);
