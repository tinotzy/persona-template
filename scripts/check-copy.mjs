#!/usr/bin/env node
/**
 * check-copy.mjs — the UI speaks Indonesian.
 *
 * The product's copy is Indonesian, but English keeps leaking in through the quiet
 * places: `aria-label`, `eyebrow`, `placeholder`, and the `label:` fields of spec and
 * fact lists. Those are exactly the strings a reviewer never sees in a screenshot and a
 * screen reader reads out loud, so they are the ones worth guarding.
 *
 * This scans the app and component trees for those four shapes and fails when a value
 * matches a small deny-list of English UI words. Brand names, ratios and Indonesian
 * loanwords ("Export", "Reset", "Preview MP4", "Template ID") are deliberately not on
 * the list: this is a guard against regressions, not a spell checker.
 *
 * Everything prints to stderr, like the other check scripts.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

let passed = 0;
const ok = (label, fn) => {
  fn();
  passed += 1;
  console.error(`  ok  ${label}`);
};

const ROOT = new URL("..", import.meta.url).pathname;
const SCANNED = ["app", "components"];

/** Words that should never appear in a user-facing string on this site. */
const ENGLISH_UI = [
  "Search",
  "Clear",
  "Cancel",
  "Close",
  "Copy",
  "Copied",
  "Loading",
  "Mobile",
  "Breadcrumb",
  "Records",
  "Matches",
  "Upstream",
  "Application",
  "Dimensions",
  "Duration",
  "Ratios",
  "Snapshotted",
  "Submit",
  "Previous",
  "Settings",
];

const DENY = new RegExp(`\\b(${ENGLISH_UI.join("|")})\\b`);

/** `aria-label="…"`, `eyebrow="…"`, `placeholder="…"`, `label: "…"` — nothing else. */
const ATTR = /(aria-label|eyebrow|placeholder|label)\s*[:=]\s*"([^"\n]{2,80})"/g;

/** Every .tsx file under the scanned trees. */
function files(dir, out = []) {
  for (const entry of readdirSync(path.join(ROOT, dir))) {
    const rel = path.join(dir, entry);
    const full = path.join(ROOT, rel);
    if (statSync(full).isDirectory()) files(rel, out);
    else if (rel.endsWith(".tsx")) out.push(rel);
  }
  return out;
}

/** Every string this file shows to a person, with the line it sits on. */
export function uiStrings(source) {
  const hits = [];
  for (const match of source.matchAll(ATTR)) {
    const line = source.slice(0, match.index).split("\n").length;
    hits.push({ key: match[1], value: match[2], line });
  }
  return hits;
}

/** The English offenders in one file. */
export function englishStrings(source) {
  return uiStrings(source).filter((hit) => DENY.test(hit.value));
}

ok("the detector catches the English that used to leak in", () => {
  const english = englishStrings(
    [
      '<nav aria-label="Breadcrumb">',
      "<input placeholder=\"Search templates\" />",
      'facts={[{ label: "Upstream total", value: 1 }]}',
      '<div aria-label="Cancel" />',
    ].join("\n"),
  );
  assert.equal(english.length, 4);
  assert.deepEqual(
    english.map((hit) => hit.value),
    ["Breadcrumb", "Search templates", "Upstream total", "Cancel"],
  );
  // Line numbers point at the offending string, not the file.
  assert.deepEqual(
    english.map((hit) => hit.line),
    [1, 2, 3, 4],
  );
});

ok("brand names, loanwords and Indonesian copy are left alone", () => {
  const fine = englishStrings(
    [
      'breadcrumb={[{ href: "/explore", label: "Katalog" }]}',
      '{ label: "CapCut", value: "1" }',
      '{ label: "Alight Motion", value: "2" }',
      '{ label: "Preview MP4", value: "Terbit" }',
      '{ label: "Template ID", value: "166" }',
      '{ label: "Ekspor", value: "Di perangkat" }',
      '<button aria-label="Cari template">',
      '<button aria-label="Hapus pencarian">',
      '<button aria-label="Preset render">',
    ].join("\n"),
  );
  assert.deepEqual(fine, []);
});

ok("no screen-reader label or spec label is still in English", () => {
  const offenders = [];
  for (const rel of SCANNED.flatMap((dir) => files(dir))) {
    const source = readFileSync(path.join(ROOT, rel), "utf8");
    for (const hit of englishStrings(source)) {
      offenders.push(`${rel}:${hit.line} ${hit.key}="${hit.value}"`);
    }
  }
  assert.deepEqual(offenders, [], `\n  ${offenders.join("\n  ")}\n`);
});

console.error(`\n${passed} groups passed`);
