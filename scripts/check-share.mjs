#!/usr/bin/env node
/**
 * check-share.mjs — the workbench settings that travel in the URL hash
 * (lib/editor/share-state.ts).
 *
 * The hash is user input: it arrives from a pasted link, from browser history, or
 * from somebody typing nonsense after `#`. So the rules that matter are the failure
 * ones — an unknown version, a broken field, an out-of-range clock — and the
 * guarantee that a restore never paints half a recipe.
 *
 * Everything prints to stderr, like the other check scripts.
 */

import assert from "node:assert/strict";

import {
  MAX_HASH_LENGTH,
  encodeShareState,
  decodeShareState,
} from "../lib/editor/share-state.ts";

let passed = 0;
const ok = (label) => {
  passed += 1;
  console.error(`  ok  ${label}`);
};

/* ------------------------------------------------------------- round trips */

{
  const state = {
    pacing: [3.2, 3.4, 3.2],
    presetId: "whip-reel",
    fit: "fill",
    quality: "1080",
    fps: 30,
    transforms: [null, { zoom: 1.25, offsetX: 0.1, offsetY: -0.2 }],
  };

  const hash = encodeShareState(state);
  assert.equal(hash, "#v1;p=3.2,3.4,3.2;e=whip-reel;f=fill;q=1080;r=30;g=1:1.25:0.1:-0.2");

  const back = decodeShareState(hash);
  assert.deepEqual(back, {
    pacing: [3.2, 3.4, 3.2],
    presetId: "whip-reel",
    fit: "fill",
    quality: "1080",
    fps: 30,
    transforms: [null, { zoom: 1.25, offsetX: 0.1, offsetY: -0.2 }],
  });

  // Equal recipes must produce equal links, or every reload rewrites history.
  assert.equal(encodeShareState(back), hash);
  // The leading hash is optional when decoding.
  assert.deepEqual(decodeShareState(hash.slice(1)), back);

  ok("a recipe survives the round trip and re-encodes to the same link");
}

{
  // Defaults carry no information and are left out.
  assert.equal(encodeShareState({}), "");
  assert.equal(encodeShareState({ transforms: [] }), "");
  // A framing equal to the engine default is not worth a character.
  assert.equal(encodeShareState({ transforms: [{ zoom: 1, offsetX: 0, offsetY: 0 }] }), "");
  // Only the differing slots are sent; untuned gaps stay null.
  assert.equal(
    encodeShareState({
      transforms: [null, null, { zoom: 1.5, offsetX: 0, offsetY: 0 }],
    }),
    "#v1;g=2:1.5:0:0",
  );

  // Numbers are rounded, so 3.204 and 3.2 are the same recipe.
  assert.equal(encodeShareState({ pacing: [3.204] }).trim(), "#v1;p=3.2");

  ok("defaults stay out of the URL and equal recipes stay equal");
}

/* ----------------------------------------------------------- bad input ---- */

{
  // Nothing at all.
  for (const hash of [null, undefined, "", "#", "#v", "#v1", "#v2;p=3.2", "#v9;e=whip-reel"]) {
    assert.equal(decodeShareState(hash), null, `expected null for ${JSON.stringify(hash)}`);
  }

  // A newer or older version is ignored entirely rather than half-read: a future
  // format may mean something different by the same keys.
  assert.equal(decodeShareState("#v2;p=3.2;e=slab-cut"), null);

  // Broken pacing drops the pacing and keeps the rest.
  for (const pacing of ["", "0.1,3.2", "31,3.2", "abc", "3.2,,4"]) {
    const decoded = decodeShareState(`#v1;p=${pacing};e=slab-cut`);
    assert.equal(decoded?.pacing, null, `pacing ${JSON.stringify(pacing)} must be dropped`);
    assert.equal(decoded?.presetId, "slab-cut");
  }

  // Out-of-range or unusable settings drop field by field, never throw.
  const messy = decodeShareState("#v1;e=Not A Preset;f=cover;q=4k;r=45;g=x:1:0:0,0:0:0:0");
  assert.deepEqual(messy, null, "a hash with nothing usable is not a state");

  const partly = decodeShareState("#v1;e=slab-cut;f=cover;q=1080;r=45");
  assert.deepEqual(partly, {
    pacing: null,
    presetId: "slab-cut",
    fit: null,
    quality: "1080",
    fps: null,
    transforms: null,
  });

  // Framing that would flip or explode a photo is rejected; the good ones survive.
  const framing = decodeShareState("#v1;g=0:0:0:0,1:abc:0:0,2:1.4:0:0,3:1:5:0");
  assert.deepEqual(framing?.transforms, [
    null,
    null,
    { zoom: 1.4, offsetX: 0, offsetY: 0 },
  ]);

  ok("a broken, future or hostile hash restores nothing half-finished");
}

/* --------------------------------------------------------------- limits --- */

{
  // 27 slots is a real record, and a schedule for it must survive.
  const pacing = Array.from({ length: 27 }, (_, index) => Number((1 + index / 10).toFixed(2)));
  const decoded = decodeShareState(encodeShareState({ pacing }));
  assert.deepEqual(decoded?.pacing, pacing);

  // Absurd lengths are refused rather than truncated into a wrong rhythm.
  assert.equal(encodeShareState({ pacing: Array.from({ length: 31 }, () => 1) }), "");
  assert.equal(decodeShareState(`#v1;p=${Array.from({ length: 31 }, () => 1).join(",")}`), null);

  // Framing is what gets sacrificed when a link would stop being pasteable.
  const bulky = Array.from({ length: 30 }, (_, index) => ({
    zoom: 1 + index / 100,
    offsetX: index / 100,
    offsetY: -index / 100,
  }));
  const long = encodeShareState({ presetId: "slab-cut", transforms: bulky });
  assert.ok(long.length <= MAX_HASH_LENGTH, "the link stays short enough to paste");
  assert.equal(decodeShareState(long)?.presetId, "slab-cut");

  ok("a 27-slot schedule survives, absurd lengths are refused, long links stay pasteable");
}

console.error(`\n${passed} groups passed`);
