#!/usr/bin/env node
/**
 * check-timing.mjs — the source-page timing reader (lib/data/source-timing.ts).
 *
 * The reader exists so the workbench can offer the template's real per-slot
 * schedule when (and only when) the source page publishes it. That makes the
 * falsification rules the important part: a page that is silent, broken, half
 * written or contradicts the catalog row must return `null` rather than a
 * schedule assembled out of guesswork.
 *
 * Everything prints to stderr, like the other check scripts.
 */

import assert from "node:assert/strict";

import {
  findProofTiming,
  proofSlots,
  timingsFromProof,
} from "../lib/data/editor-proofs.ts";
import {
  collectTimedElements,
  extractJsonBlobs,
  findSlotTimings,
  scheduleFromTimings,
} from "../lib/data/source-timing.ts";

let passed = 0;
const ok = (label) => {
  passed += 1;
  console.error(`  ok  ${label}`);
};

const structure = {
  props: {
    pageProps: {
      template: {
        id: "9124",
        duration_s: 6.5,
        structure: {
          data: {
            timeline: {
              layers: [
                { id: "a", type: "image", startTime: 0, endTime: 1.5, assetUrl: "/a.webp" },
                { id: "b", type: "image", startTime: 1.5, endTime: 3.5, assetUrl: "/b.webp" },
                { id: "c", type: "image", startTime: 3.5, endTime: 6.5, assetUrl: "/c.webp" },
                { id: "t", type: "text", startTime: 0, endTime: 6.5, text: "judul" },
              ],
            },
          },
        },
      },
    },
  },
};

/* ------------------------------------------------------------ 1. blob shapes */

{
  const nextData = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
    structure,
  )}</script></body></html>`;
  assert.equal(extractJsonBlobs(nextData).length, 1);
  assert.equal(findSlotTimings(nextData, { slots: 3, durationS: 6.5 })?.durations.length, 3);

  const jsonScript = `<script type="application/json">${JSON.stringify(structure)}</script>`;
  assert.equal(extractJsonBlobs(jsonScript).length, 1);

  // Flight chunks carry a JSON *string* that has to be unescaped first.
  const payload = JSON.stringify(structure).replace(/"/g, '\\"');
  const flight = `<script>self.__next_f.push([1,"${payload}"])</script>`;
  const fromFlight = findSlotTimings(flight, { slots: 3, durationS: 6.5 });
  assert.ok(fromFlight, "flight chunks must be readable");
  assert.deepEqual(fromFlight.durations, [1.5, 2, 3]);

  // JSON-LD is not a project structure; it must be ignored.
  const ld = `<script type="application/ld+json">{"@type":"VideoObject","duration":"PT6S"}</script>`;
  assert.deepEqual(extractJsonBlobs(ld), []);
  ok("embedded JSON is found in __NEXT_DATA__, application/json and flight chunks");
}

/* --------------------------------------------------- 2. media, not decoration */

{
  const elements = collectTimedElements([structure]);
  assert.equal(elements.length, 3, "the text layer must not count as a slot");
  for (const element of elements) assert.equal(element.type, "image");
  assert.equal(elements[0].bucket, "layers", "the key the array lived under is kept");

  // Items without a type are accepted only when they point at a file.
  const untagged = collectTimedElements([
    {
      timeline: [
        { start: 0, end: 1 },
        { start: 1, end: 2, assetUrl: "/b.webp" },
      ],
    },
  ]);
  assert.equal(untagged.length, 1, "an untimed, fileless item is not evidence");

  // start/end and from/to are both used by real builds.
  const mixed = collectTimedElements([
    {
      tracks: [
        { kind: "video", from: 0, to: 1.2, src: "/a.mp4" },
        { kind: "video", from: 1.2, to: 3, src: "/b.mp4" },
      ],
    },
  ]);
  assert.deepEqual(
    mixed.map((element) => [element.start, element.end]),
    [
      [0, 1.2],
      [1.2, 3],
    ],
  );
  ok("only timed media elements count, with the key they were nested under");
}

/* ------------------------------------------------------- 3. the strict rules */

{
  const good = collectTimedElements([structure]);
  assert.deepEqual(scheduleFromTimings(good, { slots: 3, durationS: 6.5 })?.durations, [1.5, 2, 3]);

  // Slot count from the catalog must match, or there is no schedule.
  assert.equal(scheduleFromTimings(good, { slots: 4, durationS: 6.5 }), null);
  assert.equal(scheduleFromTimings(good, { slots: null, durationS: 6.5 }), null);
  assert.equal(scheduleFromTimings(good, { slots: 1, durationS: 6.5 }), null);

  // Boundaries outside the published runtime are refused.
  assert.equal(scheduleFromTimings(good, { slots: 3, durationS: 4 }), null);

  // Overlapping elements would show two photos in one slot.
  const overlapping = [
    { start: 0, end: 3, type: "image", bucket: "layers" },
    { start: 2, end: 5, type: "image", bucket: "layers" },
    { start: 5, end: 6, type: "image", bucket: "layers" },
  ];
  assert.equal(scheduleFromTimings(overlapping, { slots: 3, durationS: 6 }), null);

  // Zero-length or reversed ranges are dropped during the walk.
  const reversed = collectTimedElements([
    {
      timeline: [
        { type: "image", start: 2, end: 1 },
        { type: "image", start: 0, end: 1 },
        { type: "image", start: 1, end: 2 },
      ],
    },
  ]);
  assert.equal(reversed.length, 2);
  ok("a schedule is returned only when count, runtime and overlaps all agree");
}

/* ------------------------------------------------ 4. duplicates and gaps */

{
  // The same layer published in both `timeline` and `slots` counts once.
  const doubled = [
    { type: "image", start: 0, end: 2, bucket: "timeline" },
    { type: "image", start: 0, end: 2, bucket: "slots" },
    { type: "image", start: 2, end: 4, bucket: "timeline" },
  ];
  const schedule = scheduleFromTimings(doubled, { slots: 2, durationS: 4 });
  assert.deepEqual(schedule?.durations, [2, 2]);

  // A gap between slots is allowed — the source may hold a frame on black — but
  // the durations stay the element lengths, not a redistribution.
  const gapped = [
    { type: "image", start: 0, end: 1, bucket: "layers" },
    { type: "image", start: 2, end: 4, bucket: "layers" },
  ];
  assert.deepEqual(scheduleFromTimings(gapped, { slots: 2, durationS: 4 })?.durations, [1, 2]);
  ok("duplicate layers collapse and gaps are preserved rather than smoothed");
}

/* --------------------------------------------------- 5. silence is not data */

{
  assert.equal(findSlotTimings("", { slots: 3, durationS: 6 }), null);
  assert.equal(findSlotTimings("<html><body>halo</body></html>", { slots: 3, durationS: 6 }), null);
  assert.equal(
    findSlotTimings("<script>self.__next_f.push([1,\"{not json\"])</script>", {
      slots: 3,
      durationS: 6,
    }),
    null,
  );
  // A page that publishes a runtime but no structure: nothing to return.
  assert.equal(
    findSlotTimings(`<script type="application/json">{"id":"1","slots":3}</script>`, {
      slots: 3,
      durationS: 6,
    }),
    null,
  );

  // A hostile payload must terminate quickly instead of walking forever.
  const deep = JSON.stringify(
    (() => {
      let node = { timeline: [] };
      for (let index = 0; index < 500; index += 1) node = { nested: node };
      return node;
    })(),
  );
  const started = Date.now();
  assert.equal(findSlotTimings(`<script type="application/json">${deep}</script>`, { slots: 3, durationS: 6 }), null);
  assert.ok(Date.now() - started < 500, "the walk must be bounded");
  ok("a silent, broken or hostile page returns null instead of inventing timing");
}

/* ------------------------------------------- timing from our own scrape ---- */

{
  // Exactly what scripts/import-templary.mjs writes into editor.json.
  const proof = {
    id: "9124",
    replaceableSlots: [
      { index: 0, startTime: 0, endTime: 4.4, duration: 4.4 },
      { index: 1, startTime: 4.4, endTime: 8.1, duration: 3.7 },
      { index: 2, startTime: 8.1, endTime: 13.2, duration: 5.1 },
    ],
  };

  const timing = timingsFromProof(proof, { slots: 3, durationS: 13.2 });
  assert.ok(timing, "a complete proof must produce a schedule");
  assert.deepEqual(timing.durations, [4.4, 3.7, 5.1]);
  assert.equal(timing.bucket, "hasil scrape · replaceableSlots");
  assert.equal(timing.endS, 13.2);

  // Out-of-order rows are sorted, not trusted as written.
  const shuffled = {
    replaceableSlots: [proof.replaceableSlots[2], proof.replaceableSlots[0], proof.replaceableSlots[1]],
  };
  assert.deepEqual(timingsFromProof(shuffled, { slots: 3, durationS: 13.2 })?.durations, [
    4.4, 3.7, 5.1,
  ]);

  // The same range under two keys must not double-count as an extra slot.
  const doubled = {
    replaceableSlots: [...proof.replaceableSlots, { ...proof.replaceableSlots[1] }],
  };
  assert.deepEqual(timingsFromProof(doubled, { slots: 3, durationS: 13.2 })?.durations, [
    4.4, 3.7, 5.1,
  ]);

  ok("a scrape proof becomes a per-slot schedule, sorted and de-duplicated");
}

{
  const proof = {
    replaceableSlots: [
      { index: 0, startTime: 0, endTime: 4 },
      { index: 1, startTime: 4, endTime: 8 },
      { index: 2, startTime: 8, endTime: 13 },
    ],
  };

  // Slot count must match the catalog row, exactly like the page reader.
  assert.equal(timingsFromProof(proof, { slots: 4, durationS: 13 }), null, "too few slots");
  assert.equal(timingsFromProof(proof, { slots: 2, durationS: 13 }), null, "too many slots");
  assert.equal(timingsFromProof(proof, { slots: null, durationS: 13 }), null, "no slot count");
  assert.equal(timingsFromProof(proof, { slots: 1, durationS: 13 }), null, "single slot");

  // Boundaries outside the published runtime are not evidence.
  assert.equal(timingsFromProof(proof, { slots: 3, durationS: 9 }), null, "past the runtime");

  // Overlaps would show two photos at once.
  const overlapping = {
    replaceableSlots: [
      { index: 0, startTime: 0, endTime: 5 },
      { index: 1, startTime: 4, endTime: 8 },
      { index: 2, startTime: 8, endTime: 13 },
    ],
  };
  assert.equal(timingsFromProof(overlapping, { slots: 3, durationS: 13 }), null);

  // Zero-length and half-written rows are dropped, which then fails the count.
  const broken = {
    replaceableSlots: [
      { index: 0, startTime: 0, endTime: 0 },
      { index: 1, startTime: 4, endTime: 8 },
      { index: 2, startTime: null, endTime: 13 },
    ],
  };
  assert.equal(timingsFromProof(broken, { slots: 3, durationS: 13 }), null);

  // Junk of every shape returns null instead of throwing at build time.
  for (const junk of [null, undefined, {}, [], "proof", 42, { replaceableSlots: "nope" }]) {
    assert.equal(timingsFromProof(junk, { slots: 3, durationS: 13 }), null);
    assert.deepEqual(proofSlots(junk), []);
  }

  ok("a proof that contradicts the catalog row is rejected, not rounded off");
}

{
  const proofs = {
    9124: {
      replaceableSlots: [
        { index: 0, startTime: 0, endTime: 6.6 },
        { index: 1, startTime: 6.6, endTime: 13.2 },
      ],
    },
  };
  const options = { slots: 2, durationS: 13.2 };

  assert.deepEqual(findProofTiming(proofs, "9124", options)?.durations, [6.6, 6.6]);
  // Numeric ids from the URL resolve against string keys.
  assert.deepEqual(findProofTiming(proofs, 9124, options)?.durations, [6.6, 6.6]);
  // Unknown ids, empty and missing maps answer null rather than throwing.
  assert.equal(findProofTiming(proofs, "166", options), null);
  assert.equal(findProofTiming({}, "9124", options), null);
  assert.equal(findProofTiming(null, "9124", options), null);
  assert.equal(findProofTiming(undefined, "9124", options), null);

  ok("a proof is looked up by id and missing entries answer null");
}

console.error(`\n${passed} groups passed`);
