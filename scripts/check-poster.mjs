#!/usr/bin/env node
/**
 * Checks for the deterministic cover poster generator (lib/cover-poster.ts).
 * Run with: node --experimental-strip-types scripts/check-poster.mjs
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";

const { posterSvg, posterDataUri, posterSize, escapeXml, aspectFromRatio } = await import(
  "../lib/cover-poster.ts"
);

let checks = 0;
const ok = (name, fn) => {
  fn();
  checks += 1;
  console.log(`  ok  ${name}`);
};

const base = {
  id: "166",
  title: "JJ AM 3 FOTO KECE",
  app: "capcut",
  ratio: "9:16",
  slots: 3,
  durationS: 25.451,
};

ok("same input produces byte-identical output", () => {
  assert.equal(posterSvg(base), posterSvg({ ...base }));
});

ok("different ids pick different palette colours", () => {
  const colors = new Set(
    ["1", "2", "3", "4", "5", "6"].map((id) => {
      const svg = posterSvg({ ...base, id });
      return /fill="(#[0-9A-F]{6})"/.exec(svg)?.[1];
    }),
  );
  assert.ok(colors.size >= 2, "expected palette variety");
});

ok("xml metacharacters are escaped", () => {
  assert.equal(escapeXml(`a & b < c > "d" 'e'`), "a &amp; b &lt; c &gt; &quot;d&quot; &apos;e&apos;");
  const svg = posterSvg({ ...base, title: `Tom & Jerry <script>alert("x")</script>` });
  assert.ok(!svg.includes("<script>"), "no raw script tag");
  assert.ok(svg.includes("&amp;"), "ampersand escaped");
});

ok("poster keeps the record's aspect ratio", () => {
  const portrait = posterSize("9:16");
  assert.ok(portrait.height > portrait.width);
  const square = posterSize("1:1");
  assert.equal(square.width, square.height);
  const wide = posterSize("16:9");
  assert.ok(wide.width > wide.height);
  assert.equal(aspectFromRatio("bogus"), 9 / 16);
});

ok("long titles wrap and ellipsise instead of overflowing", () => {
  const svg = posterSvg({
    ...base,
    title: "sangat panjang sekali judul template yang tidak akan muat dalam satu baris",
  });
  const tspans = svg.match(/<tspan/g) ?? [];
  assert.ok(tspans.length >= 2 && tspans.length <= 3, `got ${tspans.length} lines`);
  assert.ok(svg.includes("…"), "expected ellipsis");
});

ok("missing metadata degrades to explicit labels", () => {
  const svg = posterSvg({ id: "4", title: "like me", app: null, ratio: null, slots: null, durationS: null });
  assert.ok(svg.includes("ratio n/a"));
  assert.ok(svg.includes("slots n/a"));
  assert.ok(svg.includes("run n/a"));
  assert.ok(svg.includes("TEMPLATE"));
});

ok("data uri is inline svg and reasonably small", () => {
  const uri = posterDataUri(base);
  assert.ok(uri.startsWith("data:image/svg+xml;charset=utf-8,"));
  assert.ok(uri.length < 4000, `uri length ${uri.length}`);
});

ok("renders a real file for eyeballing", () => {
  writeFileSync("/tmp/poster-166.svg", posterSvg(base));
  writeFileSync("/tmp/poster-4.svg", posterSvg({ id: "4", title: "like me", app: "alight-motion", ratio: "4:5", slots: "3", durationS: 14 }));
});

console.log(`\n${checks} groups passed`);
