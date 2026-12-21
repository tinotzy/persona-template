#!/usr/bin/env node
/**
 * Checks for the Templary v5 importer (scripts/import-templary.mjs).
 * Run with: node scripts/check-templary.mjs
 */
import assert from "node:assert/strict";

const {
  buildBundle,
  toRawTemplate,
  toRawDetail,
  toEditorEntry,
  creatorOf,
  ratioOf,
  durationOf,
  slotsOf,
  platformOf,
} = await import("./import-templary.mjs");

let checks = 0;
const ok = (name, fn) => {
  fn();
  checks += 1;
  console.log(`  ok  ${name}`);
};

const capcut = {
  id: "166",
  title: "  JJ AM 3 FOTO KECE ",
  url: "https://templateviral.web.id/id/t/166",
  platform: "CapCut",
  aspectRatio: "9:16",
  resolution: { width: 1080, height: 1920 },
  duration: 25.451,
  metadata: { photoCount: 3 },
  preview: "https://templateviral.web.id/api/t/166/preview.mp4",
  cover: "https://templateviral.web.id/api/t/166/cover.webp",
  previewInfo: { available: true },
  creator: "@prstsean",
  editableStatus: "editable",
  replaceableSlots: [
    { index: 0, startTime: 0, endTime: 2.5, duration: 2.5 },
    { index: 1, startTime: 2.5, endTime: 5, duration: 2.5 },
    { index: 2, startTime: 5, endTime: null },
  ],
  editor: {
    timelineAvailable: true,
    timeline: [{ type: "video" }, { type: "text" }],
    missing: ["audio"],
    requirements: { photoCount: 3 },
  },
  transitions: [{ name: "Whip reel" }, { name: "Whip reel" }, { type: "flash" }],
  effects: [{ name: "Flash sheet" }],
  animations: [],
  sourceLinks: [{ url: "https://www.tiktok.com/@prstsean/video/123" }],
  scrape: { relatedIds: ["190", "190", "9124", "abc", null] },
};

const alight = {
  id: "208",
  title: "#Ryzenzkidss: Pak Ko Di",
  url: "https://templateviral.web.id/id/t/208",
  category: "Alight Motion",
  aspectRatio: "9:16",
  resolution: { width: 720, height: 1280 },
  duration: "15.1",
  metadata: {},
  thumbnail: "https://templateviral.web.id/api/t/208/cover.webp",
  previewInfo: { available: false },
  preview: "https://templateviral.web.id/api/t/208/preview.mp4",
  creator: "ryzen_realcuy",
  editableStatus: "guess-me",
  replaceableSlots: [],
  editor: {},
  scrape: { relatedIds: [] },
};

ok("capcut record maps to our catalog row", () => {
  const row = toRawTemplate(capcut);
  assert.equal(row.id, "166");
  assert.equal(row.title, "JJ AM 3 FOTO KECE");
  assert.equal(row.app, "capcut");
  assert.equal(row.ratio, "9:16");
  assert.equal(row.width, 1080);
  assert.equal(row.height, 1920);
  assert.equal(row.duration_s, 25.451);
  assert.equal(row.slots, 3);
  assert.equal(row.preview, true);
  assert.equal(row.cover_url, "https://templateviral.web.id/api/t/166/cover.webp");
  assert.equal(row.preview_url, "https://templateviral.web.id/api/t/166/preview.mp4");
  assert.equal(row.page_url, "https://templateviral.web.id/id/t/166");
});

ok("alight motion normalises and falls back to thumbnail for the cover", () => {
  const row = toRawTemplate(alight);
  assert.equal(row.app, "alight-motion");
  assert.equal(row.duration_s, 15.1);
  assert.equal(row.cover_url, "https://templateviral.web.id/api/t/208/cover.webp");
  assert.equal(row.preview, false, "previewInfo.available=false must win over a stray URL");
});

ok("missing fields stay null — nothing is invented", () => {
  const row = toRawTemplate({ id: "9999", title: "Kosong", platform: "capcut" });
  assert.equal(row.ratio, null);
  assert.equal(row.width, null);
  assert.equal(row.height, null);
  assert.equal(row.duration_s, null);
  assert.equal(row.slots, null);
  assert.equal(row.preview, false);
  assert.equal(row.cover_url, null);
  assert.equal(row.preview_url, null);
  assert.equal(row.page_url, null);
});

ok("invalid ratios and out-of-range numbers are rejected", () => {
  assert.equal(ratioOf("9:16"), "9:16");
  assert.equal(ratioOf("16 : 9"), "16:9");
  assert.equal(ratioOf("0:16"), null);
  assert.equal(ratioOf("9x16"), null);
  assert.equal(ratioOf(null), null);
  assert.equal(durationOf(0), null);
  assert.equal(durationOf(4000), null);
  assert.equal(durationOf("abc"), null);
  assert.equal(durationOf("25.5"), 25.5);
  assert.equal(slotsOf({ metadata: { photoCount: 0 } }), null);
  assert.equal(slotsOf({ metadata: { photoCount: 201 } }), null);
  assert.equal(slotsOf({ metadata: { photoCount: 1.5 } }), null);
  assert.equal(slotsOf({ editor: { requirements: { photoCount: 3 } } }), 3);
});

ok("platforms map from platform or category, unknown stays null", () => {
  assert.equal(platformOf({ platform: "CapCut" }), "capcut");
  assert.equal(platformOf({ category: "Alight Motion" }), "alight-motion");
  assert.equal(platformOf({ platform: "  " }), null);
  assert.equal(platformOf({ platform: "TikTok" }), null);
});

ok("creator handle survives, bare names stay names", () => {
  assert.deepEqual(creatorOf({ creator: "@Seann" }), { handle: "Seann", name: null });
  // A bare name is not proof of a TikTok handle — it is only recorded as the author.
  assert.deepEqual(creatorOf({ creator: "Seann" }), { handle: null, name: "Seann" });
  assert.deepEqual(creatorOf({ creator: "ryzen_realcuy", sourceLinks: [] }), {
    handle: null,
    name: "ryzen_realcuy",
  });
  assert.deepEqual(creatorOf({ sourceLinks: [{ url: "https://www.tiktok.com/@ryzen_realcuy/video/9" }] }), {
    handle: "ryzen_realcuy",
    name: null,
  });
});

ok("detail row keeps numeric related ids and drops empty keys", () => {
  const detail = toRawDetail(capcut);
  assert.deepEqual(detail.related, [{ id: "190" }, { id: "9124" }]);
  assert.equal(detail.tiktokUsername, "prstsean");
  assert.equal("songs" in detail, false, "no invented song metadata");
  assert.equal("author" in detail, false);

  const partial = toRawDetail(alight);
  assert.equal(partial.author, "ryzen_realcuy");
  assert.equal("related" in partial, false, "empty related list must not override live data");
});

ok("editor structure only records proven values", () => {
  const entry = toEditorEntry(capcut);
  assert.equal(entry.editableStatus, "editable");
  assert.equal(entry.replaceableSlots.length, 2, "slot without endTime cannot prove a range");
  assert.equal(entry.timelineAvailable, true);
  assert.equal(entry.timelineElements, 2);
  assert.deepEqual(entry.transitions, ["Whip reel", "flash"]);
  assert.deepEqual(entry.effects, ["Flash sheet"]);
  assert.deepEqual(entry.animations, []);
  assert.deepEqual(entry.missing, ["audio"]);
  assert.deepEqual(entry.resolutions, [{ width: 1080, height: 1920 }]);

  const unknown = toEditorEntry(alight);
  assert.equal(unknown.editableStatus, null, "unrecognised status is not upgraded");
  assert.deepEqual(unknown.replaceableSlots, []);
  assert.equal(unknown.timelineAvailable, false);
});

ok("buildBundle assembles all four files and counts apps", () => {
  const bundle = buildBundle({
    schemaVersion: "5.0.0",
    finishedAt: "2026-12-19T10:00:00.000Z",
    total: 531,
    templates: [capcut, alight, { ...capcut }],
  });
  assert.equal(bundle.templates.length, 2, "duplicate ids collapse");
  assert.deepEqual(bundle.meta.counts, { total: 2, capcut: 1, "alight-motion": 1, details: 2 });
  assert.equal(bundle.meta.upstreamTotals.all, 531);
  assert.equal(bundle.meta.capturedAt, "2026-12-19T10:00:00.000Z");
  assert.ok(bundle.details["166"] && bundle.details["208"]);
  assert.equal(Object.keys(bundle.editor).length, 2);
});

ok("buildBundle refuses non-Templary payloads", () => {
  assert.throws(() => buildBundle(null), /not an object/);
  assert.throws(() => buildBundle({ schemaVersion: "4.0.0", templates: [capcut] }), /not 5\.0\.0/);
  assert.throws(() => buildBundle({ schemaVersion: "5.0.0", templates: [] }), /empty/);
  assert.throws(() => buildBundle({ schemaVersion: "5.0.0", templates: [{ id: "x" }] }), /no usable/);
  const forced = buildBundle({ schemaVersion: "4.0.0", templates: [alight] }, { allowSchemaMismatch: true });
  assert.equal(forced.templates.length, 1);
});

/* -------------------- end-to-end: scraper -> importer -------------------- */

const scraper = await import("../tools/scraper.js").then(
  (mod) => mod.default ?? mod,
  () => null,
);

if (scraper) {
  const timing = (start, end) => ({ valid: true, start, end });
  const detail = {
    name: "Uji Struktur",
    platform: "capcut",
    category: "CapCut",
    duration: 15,
    aspectRatio: "9:16",
    resolution: { width: 1080, height: 1920 },
    photoCount: 3,
    preview: {
      videoUrl: "https://templateviral.web.id/api/t/999/preview.mp4",
      posterUrl: null,
      coverUrl: "https://templateviral.web.id/api/t/999/cover.webp",
      embedUrl: null,
    },
    siteSlots: [
      { id: "a", type: "image", replaceable: true, timing: timing(0, 5), source: "structure.data.timeline.slots" },
      { id: "b", type: "image", replaceable: true, timing: timing(5, 10), source: "structure.data.timeline.slots" },
    ],
    timeline: [
      { id: "a", type: "image", timing: timing(0, 5), source: "structure.data.timeline.layers" },
      { id: "b", type: "image", timing: timing(5, 10), source: "structure.data.timeline.layers" },
    ],
    media: [],
    sourceLinks: [{ url: "https://www.tiktok.com/@uji/video/1" }],
    creator: "@uji",
  };
  const source = {
    id: "999",
    url: "https://templateviral.web.id/id/t/999",
    name: "Uji Struktur",
    platformHint: "capcut",
    relatedIds: ["190"],
    listedIn: ["/id/capcut"],
    filters: [],
    detailScraped: true,
    listThumbnail: null,
    detail,
  };

  ok("scraper output round-trips through the importer", () => {
    const record = scraper.buildRecord(source);
    assert.equal(record.editableStatus, "editable");
    const bundle = buildBundle({ schemaVersion: scraper.SCHEMA_VERSION, templates: [record] });
    const row = bundle.templates[0];
    assert.equal(row.id, "999");
    assert.equal(row.app, "capcut");
    assert.equal(row.ratio, "9:16");
    assert.equal(row.slots, 3);
    assert.equal(row.preview_url, detail.preview.videoUrl);
    assert.equal(bundle.details["999"].tiktokUsername, "uji");
    assert.deepEqual(bundle.details["999"].related, [{ id: "190" }]);
    assert.equal(bundle.editor["999"].editableStatus, "editable");
    assert.deepEqual(bundle.editor["999"].replaceableSlots, [
      { index: 0, startTime: 0, endTime: 5, duration: 5 },
      { index: 1, startTime: 5, endTime: 10, duration: 5 },
    ]);
  });

  ok("scraper refuses to call a preview-only template editable", () => {
    const record = scraper.buildRecord({
      ...source,
      detail: { ...detail, siteSlots: [], timeline: [] },
    });
    assert.equal(record.editableStatus, "not_editable");
    const bundle = buildBundle({ schemaVersion: scraper.SCHEMA_VERSION, templates: [record] });
    assert.deepEqual(bundle.editor["999"].replaceableSlots, []);
    assert.equal(bundle.templates[0].slots, 3, "declared photo count is still published");
  });
} else {
  console.log("  --  scraper round-trip skipped (axios/cheerio not installed)");
}

console.log(`\n${checks} groups passed`);
