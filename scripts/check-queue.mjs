#!/usr/bin/env node
/**
 * Checks for the export queue (lib/editor/export-queue.ts).
 *
 * The store itself is IndexedDB and needs a browser, but everything that decides *what*
 * gets recorded — the job shape, the clamps, the totals and the labels — is pure and is
 * what these groups pin down.
 *
 * Run with: node --experimental-strip-types scripts/check-queue.mjs
 */
import assert from "node:assert/strict";

import {
  MAX_CLIP_S,
  MAX_QUEUE_JOBS,
  MAX_QUEUE_SLOTS,
  MIN_CLIP_S,
  makeQueueJob,
  queueJobBytes,
  queueJobFilledSlots,
  queueJobLabel,
  queueProgressLabel,
  queueSummaryLabel,
  queueTotals,
} from "../lib/editor/export-queue.ts";

const checks = [];
function ok(name, fn) {
  fn();
  checks.push(name);
  console.error(`  ok  ${name}`);
}

function blob(bytes) {
  return new Blob([new Uint8Array(bytes)]);
}

function baseInput(overrides = {}) {
  return {
    templateId: "267",
    title: "CapCut · Record #267",
    presetId: "clean",
    width: 1080,
    height: 1922,
    slotCount: 4,
    durationS: 12.5,
    pacing: null,
    fill: "fill",
    transforms: [null, null, null, null],
    quality: "1080",
    fps: 30,
    slots: [
      { name: "a.jpg", blob: blob(1_000) },
      { name: "b.jpg", blob: blob(2_000) },
      null,
      undefined,
    ],
    ...overrides,
  };
}

ok("a job needs at least one photo, and empty slots are skipped", () => {
  assert.equal(makeQueueJob(baseInput({ slots: [null, undefined] })), null);
  assert.equal(makeQueueJob(baseInput({ slots: [] })), null);

  const job = makeQueueJob(baseInput(), { now: 1_000, id: "job-1" });
  assert.ok(job);
  assert.equal(job.id, "job-1");
  assert.equal(job.createdAt, 1_000);
  assert.equal(queueJobFilledSlots(job), 2);
  assert.equal(queueJobBytes(job), 3_000);
  assert.equal(job.slots.length, 4);
  assert.equal(job.slots[2], null);
});

ok("job numbers are clamped to what the recorder can actually handle", () => {
  const job = makeQueueJob(
    baseInput({
      slotCount: 400,
      durationS: 900,
      fps: 45,
      quality: "8k",
      width: 9_999,
      height: 9_999,
      slots: Array.from({ length: MAX_QUEUE_SLOTS + 6 }, (_, index) => ({
        name: `s${index}.jpg`,
        blob: blob(10),
      })),
    }),
    { now: 2, id: "job-2" },
  );
  assert.ok(job);
  assert.equal(job.slotCount, MAX_QUEUE_SLOTS);
  assert.equal(job.slots.length, MAX_QUEUE_SLOTS, "slots past the ceiling are dropped");
  assert.equal(job.durationS, MAX_CLIP_S);
  assert.equal(job.fps, 30, "45 fps falls back to 30");
  assert.equal(job.quality, "1080", "an unknown quality falls back to 1080p");
  assert.equal(job.width, 4096);
  assert.equal(job.height, 4096);

  const tiny = makeQueueJob(baseInput({ durationS: 0.2, fps: 60 }), { now: 3, id: "job-3" });
  assert.ok(tiny);
  assert.equal(tiny.durationS, MIN_CLIP_S);
  assert.equal(tiny.fps, 60);
});

ok("pacing travels with the job, clamped, or not at all", () => {
  const even = makeQueueJob(baseInput(), { now: 4, id: "even" });
  assert.ok(even);
  assert.equal(even.pacing, null, "even tiling stays null so the recorder re-tiles it");

  const pinned = makeQueueJob(
    baseInput({ pacing: [2, 0.01, 40, 3.25] }),
    { now: 5, id: "pinned" },
  );
  assert.ok(pinned);
  assert.deepEqual(pinned.pacing, [2, 0.2, 30, 3.25]);

  const empty = makeQueueJob(baseInput({ pacing: [] }), { now: 6, id: "empty" });
  assert.ok(empty);
  assert.equal(empty.pacing, null);
});

ok("queue totals add up across jobs", () => {
  const first = makeQueueJob(baseInput({ durationS: 10 }), { now: 7, id: "a" });
  const second = makeQueueJob(
    baseInput({
      templateId: "38",
      durationS: 41.9,
      slots: [
        { name: "c.jpg", blob: blob(1_048_576) },
        { name: "d.jpg", blob: blob(1_048_576) },
      ],
    }),
    { now: 8, id: "b" },
  );
  assert.ok(first && second);

  assert.deepEqual(queueTotals([first, second]), {
    jobs: 2,
    slots: 4,
    bytes: 3_000 + 2 * 1_048_576,
    seconds: 51.9,
  });
  assert.deepEqual(queueTotals([]), { jobs: 0, slots: 0, bytes: 0, seconds: 0 });
});

ok("labels say what will be recorded, including the empty slots", () => {
  const job = makeQueueJob(baseInput({ durationS: 41.94 }), { now: 9, id: "label" });
  assert.ok(job);
  const label = queueJobLabel(job);
  assert.match(label, /^CapCut · Record #267 · 2\/4 slot · 41\.9 s · 1080×1922 · 30 fps · /);
  assert.match(label, /KB$/);

  assert.equal(queueSummaryLabel([]), "Antrean kosong");
  // 84 s is past the 60 s ceiling, so the summary adds 41.9 + 60.
  const second = makeQueueJob(baseInput({ durationS: 84 }), { now: 10, id: "label-2" });
  assert.ok(second);
  const summary = queueSummaryLabel([job, second]);
  assert.match(summary, /^2 klip · 4 slot · 1:41 total · /);
});

ok("the progress line never points outside the queue", () => {
  const first = makeQueueJob(baseInput({ durationS: 10 }), { now: 11, id: "p1" });
  const second = makeQueueJob(baseInput({ durationS: 20, templateId: "38" }), {
    now: 12,
    id: "p2",
  });
  assert.ok(first && second);

  assert.equal(queueProgressLabel([first, second], 0), "Merekam 1 dari 2 · CapCut · Record #267 · 10.0 s");
  assert.equal(queueProgressLabel([first, second], 1), "Merekam 2 dari 2 · CapCut · Record #267 · 20.0 s");
  assert.equal(queueProgressLabel([first, second], 9), "Merekam 2 dari 2 · CapCut · Record #267 · 20.0 s");
  assert.equal(queueProgressLabel([first, second], -3), "Merekam 1 dari 2 · CapCut · Record #267 · 10.0 s");
  assert.equal(queueProgressLabel([], 0), "Antrean kosong");
});

ok("the queue cap is small enough that one run stays watchable", () => {
  assert.ok(MAX_QUEUE_JOBS >= 2 && MAX_QUEUE_JOBS <= 12, `cap is ${MAX_QUEUE_JOBS}`);
  assert.ok(MAX_QUEUE_SLOTS === 30, "the queue keeps the workbench's 30-slot ceiling");
});

console.error(`\n${checks.length} groups passed`);
