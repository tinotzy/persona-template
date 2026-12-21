#!/usr/bin/env node
/**
 * check-import.mjs — the bridge from a scrape to a working admin import.
 *
 * `import-templary.mjs` writes four files; the admin area accepts one combined document.
 * `build-import-payload.mjs` is that bridge, and this script keeps it honest:
 *
 *   - the shipped sample in data/samples/ still validates through the same function the
 *     route uses, so the documented example cannot rot;
 *   - a payload built from the real snapshot survives validation;
 *   - a payload carrying an `editor` block really does end up with a usable per-slot
 *     schedule for the records that publish one — the whole point of the import path;
 *   - junk in the `editor` block degrades to "no pacing", never to a wrong rhythm.
 *
 * Everything prints to stderr, like the other check scripts.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { buildPayload, readableProofs } from "./build-import-payload.mjs";
import { timingsFromProof } from "../lib/data/editor-proofs.ts";
import { validateImportPayload } from "../lib/data/validate.ts";

let passed = 0;
const ok = (label, fn) => {
  fn();
  passed += 1;
  console.error(`  ok  ${label}`);
};

const read = (rel) => JSON.parse(readFileSync(new URL(`../${rel}`, import.meta.url), "utf8"));

ok("the shipped sample still validates through the import route's own validator", () => {
  const sample = read("data/samples/import-two-records.json");
  const result = validateImportPayload(sample);

  assert.equal(result.ok, true, result.errors.join(" "));
  assert.equal(result.templates.length, sample.templates.length);
  assert.equal(Object.keys(result.details).length, Object.keys(sample.details).length);
  assert.deepEqual(result.editorProofs, {}, "the sample carries no proof, so none is invented");
  assert.equal(result.capturedAt, sample.capturedAt);

  // It stays small enough to paste into the admin form by hand.
  const bytes = JSON.stringify(sample).length;
  assert.ok(bytes < 100_000, `the sample should stay reviewable, got ${bytes} bytes`);
});

ok("a payload built from the real snapshot validates and reports what it carries", () => {
  const templates = read("data/source/templates.json");
  const details = read("data/source/details.json");
  const meta = read("data/source/meta.json");

  const full = buildPayload({ templates, details, meta });
  const result = validateImportPayload(full);
  assert.equal(result.ok, true, result.errors.join(" "));
  assert.equal(result.templates.length, templates.length);
  assert.equal("editor" in full, false, "an empty editor block is not worth sending");

  // --limit keeps the related details and proofs, and drops the rest.
  const small = buildPayload({ templates, details, meta, limit: 2 });
  assert.equal(small.templates.length, 2);
  // The scrape's own timestamp wins; a caller-supplied one only fills the gap.
  assert.equal(small.capturedAt, meta.capturedAt);
  assert.equal(
    buildPayload({ templates, details: {}, meta: null, limit: 1, now: "2026-12-19T00:00:00.000Z" })
      .capturedAt,
    "2026-12-19T00:00:00.000Z",
  );
  const keptIds = new Set(small.templates.map((record) => String(record.id)));
  for (const id of Object.keys(small.details)) {
    assert.ok(keptIds.has(String(id)), `detail ${id} does not belong to a kept record`);
  }
  assert.equal(validateImportPayload(small).ok, true);

  // No templates at all is a loud failure, not an empty import.
  assert.throws(() => buildPayload({ templates: [], details: {} }), /non-empty/);
});

ok("an imported proof becomes a real schedule for the record it belongs to", () => {
  const templates = read("data/source/templates.json");
  const detail = read("data/source/details.json");
  const meta = read("data/source/meta.json");

  // A record with a published slot count and runtime is the only kind a proof can serve.
  const target = templates.find(
    (record) => typeof record.slots === "number" && record.slots >= 3 && typeof record.duration_s === "number",
  );
  assert.ok(target, "the snapshot should hold at least one record with slots and a runtime");

  const slots = target.slots;
  const step = Math.round((target.duration_s / slots) * 1000) / 1000;
  const replaceableSlots = Array.from({ length: slots }, (_, index) => ({
    index,
    startTime: Math.round(index * step * 1000) / 1000,
    endTime: Math.round((index + 1) * step * 1000) / 1000,
    duration: step,
  }));

  const payload = buildPayload({
    templates,
    details: detail,
    meta,
    editor: { [target.id]: { replaceableSlots } },
    limit: 5,
  });

  // The record has to survive --limit for the assertion to mean anything.
  if (!payload.templates.some((record) => String(record.id) === String(target.id))) {
    payload.templates.unshift(target);
  }

  assert.equal(readableProofs(payload.editor), 1, "the proof carries a usable range");

  const validation = validateImportPayload(payload);
  assert.equal(validation.ok, true, validation.errors.join(" "));
  const proof = validation.editorProofs[String(target.id)];
  assert.ok(proof, "the proof survived sanitisation");

  const timing = timingsFromProof(proof, { slots, durationS: target.duration_s });
  assert.ok(timing, "and turns into a schedule");
  assert.equal(timing.durations.length, slots);
  // The schedule covers the published runtime, which is what the workbench tiles.
  assert.ok(Math.abs(timing.endS - target.duration_s) < 1, `end ${timing.endS} vs ${target.duration_s}`);
});

ok("junk in the editor block costs the pacing but never the catalog", () => {
  const templates = read("data/source/templates.json");
  const detail = read("data/source/details.json");
  const meta = read("data/source/meta.json");

  const payload = buildPayload({
    templates,
    details: detail,
    meta,
    editor: {
      166: { replaceableSlots: [{ startTime: "nol", endTime: 5 }] },
      9124: { replaceableSlots: [{ startTime: 5, endTime: 5 }] },
      267: "bukan object",
    },
    limit: 3,
  });

  assert.equal(readableProofs(payload.editor), 0, "no entry has a usable range");

  const validation = validateImportPayload(payload);
  assert.equal(validation.ok, true, "the catalog import still goes through");
  assert.deepEqual(validation.editorProofs, {}, "and no rhythm is invented from the junk");
  assert.ok(
    validation.warnings.some((warning) => warning.includes("dropped")),
    "the operator is told the timing block was unusable",
  );
});

console.error(`\n${passed} groups passed`);
