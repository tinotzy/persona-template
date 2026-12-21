#!/usr/bin/env node
/**
 * Checks for the "build from a link" parser (lib/link/parse.ts).
 * Run with: node --experimental-strip-types scripts/check-link.mjs
 *
 * The fixtures below are hand-written to mirror the markup shapes the real
 * pages publish (Open Graph, Twitter cards, JSON-LD, oEmbed JSON). They are
 * fixtures, not captured pages — the parser never assumes more than these keys.
 */
import assert from "node:assert/strict";

const link = await import("../lib/link/parse.ts");
const {
  inferApp,
  linkRejectReason,
  detectSource,
  parseMeta,
  parseTitleTag,
  durationFromIso,
  ratioFromSize,
  extractTemplateLink,
  draftFromHtml,
  draftFromOEmbed,
  draftIdFor,
  oembedUrlFor,
  decodeEntities,
} = link;

let checks = 0;
const ok = (name, fn) => {
  fn();
  checks += 1;
  console.log(`  ok  ${name}`);
};

const CAPCUT_HTML = `<!doctype html><html><head>
<meta charset="utf-8">
<title>JJ AM 3 FOTO KECE - CapCut</title>
<meta property="og:title" content="JJ AM 3 FOTO KECE - CapCut">
<meta property="og:image" content="https://cdn.example.com/capcut/166.webp">
<meta property="og:video" content="https://cdn.example.com/capcut/166.mp4">
<meta property="og:video:width" content="1080">
<meta property="og:video:height" content="1920">
<meta name="description" content="Pakai template JJ AM 3 FOTO KECE">
<script type="application/ld+json">{"@type":"VideoObject","duration":"PT25.5S","width":1080,"height":1920}</script>
</head><body><div id="app"></div></body></html>`;

const ALIGHT_HTML = `<!doctype html><html><head>
<meta name='twitter:title' content='Preset Alight &amp; Motion: kau tersenyum' />
<meta name='twitter:image' content='https://cdn.example.com/am/59.jpg' />
<meta name='twitter:player:stream' content='https://cdn.example.com/am/59.mp4' />
</head><body></body></html>`;

const EMPTY_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;

/* 1 — SSRF guard */
ok("private and malformed links are refused", () => {
  const blocked = [
    "",
    "   ",
    "not a link",
    "ftp://example.com/t/1",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "http://localhost:3000/t/1",
    "http://127.0.0.1/t/1",
    "http://10.0.0.5/t/1",
    "http://192.168.1.4/",
    "http://172.16.4.9/",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://intranet/t/1",
    "http://user:pass@capcut.com/t/1",
    "http://capcut.com:8080/t/1",
    "https://box.local/t/1",
  ];
  for (const value of blocked) {
    assert.ok(linkRejectReason(value), `should have been refused: ${value}`);
  }
  const allowed = [
    "https://www.capcut.com/t/123",
    "https://capcut.com/template-detail/123?x=1",
    "https://alightmotion.com/preset/abc",
    "https://www.tiktok.com/@someone/video/7300000000000000000",
    "https://youtu.be/dQw4w9WgXcQ",
    "http://example.com/t/1",
  ];
  for (const value of allowed) {
    assert.equal(linkRejectReason(value), null, `should have been allowed: ${value}`);
  }
});

/* 2 — source detection */
ok("source detection covers the four share formats", () => {
  assert.deepEqual(detectSource("https://www.capcut.com/t/166"), {
    kind: "capcut",
    host: "capcut.com",
    id: "166",
  });
  assert.equal(detectSource("https://capcut.com/template-detail/999?lang=id").id, "999");
  assert.equal(detectSource("https://alightmotion.com/share/preset/abc").kind, "alight-motion");
  assert.equal(detectSource("https://vm.tiktok.com/ZMabc/").kind, "tiktok");
  assert.equal(detectSource("https://www.tiktok.com/@x/video/730").id, "730");
  assert.equal(detectSource("https://youtu.be/dQw4w9WgXcQ").id, "dQw4w9WgXcQ");
  assert.equal(detectSource("https://www.youtube.com/watch?v=abc123").id, "abc123");
  assert.equal(detectSource("https://www.youtube.com/shorts/xyz").id, "xyz");
  assert.equal(detectSource("https://example.com/whatever").kind, "other");
  assert.equal(detectSource("nonsense").kind, "other");
  assert.equal(oembedUrlFor("https://www.tiktok.com/@x/video/730", "tiktok").startsWith("https://www.tiktok.com/oembed?url="), true);
  assert.equal(oembedUrlFor("https://www.youtube.com/watch?v=abc123", "youtube").includes("youtube.com/oembed"), true);
  assert.equal(oembedUrlFor("https://www.capcut.com/t/1", "capcut"), null);
  assert.equal(oembedUrlFor("http://localhost/x", "tiktok"), null);
});

/* 3 — meta / title / entity parsing */
ok("meta tags are read regardless of order, quoting or entities", () => {
  const meta = parseMeta(CAPCUT_HTML + ALIGHT_HTML);
  assert.equal(meta["og:title"], "JJ AM 3 FOTO KECE - CapCut");
  assert.equal(meta["og:video:width"], "1080");
  assert.equal(meta["twitter:title"], "Preset Alight & Motion: kau tersenyum");
  assert.equal(parseTitleTag(CAPCUT_HTML), "JJ AM 3 FOTO KECE - CapCut");
  assert.equal(parseTitleTag(EMPTY_HTML), null);
  assert.equal(decodeEntities("&#39;a&#x27; &amp; &quot;b&quot; &#128512;"), "'a' & \"b\" 😀");
});

/* 4 — duration parsing */
ok("ISO-8601 and plain-second durations", () => {
  assert.equal(durationFromIso("PT15S"), 15);
  assert.equal(durationFromIso("PT25.5S"), 25.5);
  assert.equal(durationFromIso("PT1M5S"), 65);
  assert.equal(durationFromIso("PT1H2M3S"), 3723);
  // Anything a day or longer is not a short-form template, so it is refused.
  assert.equal(durationFromIso("P1DT1S"), null);
  assert.equal(durationFromIso("25"), 25);
  assert.equal(durationFromIso("25.5"), 25.5);
  for (const bad of [null, undefined, "", "PT", "P", "abc", "PT99999H", "0"]) {
    assert.equal(durationFromIso(bad), null, `should be null: ${bad}`);
  }
});

/* 5 — aspect ratio mapping */
ok("dimensions map to a ratio only when they really match", () => {
  assert.equal(ratioFromSize(1080, 1920), "9:16");
  assert.equal(ratioFromSize(1920, 1080), "16:9");
  assert.equal(ratioFromSize(1080, 1080), "1:1");
  assert.equal(ratioFromSize(1080, 1350), "4:5");
  assert.equal(ratioFromSize(1440, 1080), "4:3");
  assert.equal(ratioFromSize(null, 1920), null);
  assert.equal(ratioFromSize(0, 0), null);
  assert.equal(ratioFromSize(1170, 2532), null, "odd phone crops must stay unlabelled");
});

/* 6 — CapCut draft */
ok("CapCut page yields a complete draft", () => {
  const draft = draftFromHtml("https://www.capcut.com/t/166", CAPCUT_HTML);
  assert.equal(draft.title, "JJ AM 3 FOTO KECE");
  assert.equal(draft.app, "capcut");
  assert.equal(draft.appLabel, "CapCut");
  assert.equal(draft.ratio, "9:16");
  assert.equal(draft.width, 1080);
  assert.equal(draft.height, 1920);
  assert.equal(draft.durationS, 25.5);
  assert.equal(draft.coverUrl, "https://cdn.example.com/capcut/166.webp");
  assert.equal(draft.previewUrl, "https://cdn.example.com/capcut/166.mp4");
  assert.equal(draft.slots, null, "slot count must never be invented");
  assert.ok(draft.notes.some((note) => note.includes("slot count")));
  assert.equal(draft.sourceHost, "capcut.com");
  assert.equal(draft.sourceKind, "capcut");
  assert.ok(draftIdFor(draft).startsWith("link-"));
  assert.equal(draftIdFor(draft), draftIdFor(draftFromHtml("https://www.capcut.com/t/166", CAPCUT_HTML)));
});

/* 7 — Alight Motion draft via Twitter cards */
ok("Alight Motion card uses twitter meta and strips entities", () => {
  const draft = draftFromHtml("https://alightmotion.com/share/preset/59", ALIGHT_HTML);
  assert.equal(draft.title, "Preset Alight & Motion: kau tersenyum");
  assert.equal(draft.app, "alight-motion");
  assert.equal(draft.coverUrl, "https://cdn.example.com/am/59.jpg");
  assert.equal(draft.previewUrl, "https://cdn.example.com/am/59.mp4");
  assert.equal(draft.ratio, null);
  assert.equal(draft.durationS, null);
  assert.ok(draft.notes.some((note) => note.includes("Runtime")));
});

/* 8 — oEmbed drafts */
ok("oEmbed drafts keep the caption's template link", () => {
  const tiktok = draftFromOEmbed("https://www.tiktok.com/@someone/video/730", {
    title: "jj effect 🔥 template di caption",
    author_name: "someone",
    author_url: "https://www.tiktok.com/@someone",
    thumbnail_url: "https://cdn.example.com/tt.jpg",
  });
  assert.equal(tiktok.title, "jj effect 🔥 template di caption");
  assert.equal(tiktok.creatorHandle, "someone");
  assert.equal(tiktok.coverUrl, "https://cdn.example.com/tt.jpg");
  assert.equal(tiktok.app, "other");
  assert.equal(tiktok.ratio, null);

  const youtube = draftFromOEmbed("https://youtu.be/dQw4w9WgXcQ", {
    title: "Tutorial bikin JJ - pakai https://www.capcut.com/t/166 - YouTube",
    author_name: "Editor",
    thumbnail_url: "https://cdn.example.com/yt.jpg",
  });
  assert.equal(youtube.title, "Tutorial bikin JJ - pakai https://www.capcut.com/t/166");
  assert.equal(youtube.templateLink, "https://www.capcut.com/t/166");
  assert.equal(extractTemplateLink("cek https://capcut.com/t/166, keren"), "https://capcut.com/t/166");
  assert.equal(extractTemplateLink("no link here"), null);
});

/* 9 — branding is peeled off the title and the app can be inferred */
ok("title branding is peeled and the app is inferred", () => {
  const html = `<!doctype html><html><head>
<meta property="og:title" content="#Ryzenzkidss: Pak Ko Di | Alight Motion Preset | Template Viral">
<meta property="og:image" content="https://example.com/c.webp">
</head><body></body></html>`;
  const draft = draftFromHtml("https://templateviral.web.id/t/208", html);
  assert.equal(draft.title, "#Ryzenzkidss: Pak Ko Di");
  assert.equal(draft.app, "alight-motion");
  assert.equal(draft.appLabel, "Alight Motion");
  assert.ok(draft.notes.some((note) => note.includes("inferred")));

  assert.equal(inferApp("other", "JJ template capcut", null), "capcut");
  assert.equal(inferApp("other", null, "preset dari Alight Motion"), "alight-motion");
  assert.equal(inferApp("other", "random video", null), "other");
  assert.equal(inferApp("capcut", "anything", null), "capcut");

  // A title that only has a brand segment left keeps something readable.
  assert.equal(
    draftFromHtml("https://example.com/x", `<meta property="og:title" content="CapCut">`).title,
    "CapCut",
  );
});

/* 10 — pages without metadata degrade honestly */
ok("a metadata-free page still returns a usable, honest draft", () => {
  const draft = draftFromHtml("https://example.com/t/1", EMPTY_HTML);
  assert.equal(draft.title, null);
  assert.equal(draft.coverUrl, null);
  assert.equal(draft.durationS, null);
  assert.equal(draft.app, "other");
  assert.ok(draft.notes.length >= 4);
  assert.doesNotThrow(() => draftFromHtml("https://example.com/t/1", ""));
  assert.equal(draftFromHtml("https://example.com/t/1", "").title, null);
  assert.doesNotThrow(() => draftFromOEmbed("https://tiktok.com/@a/video/1", null));
  assert.equal(draftFromOEmbed("https://tiktok.com/@a/video/1", null).title, null);
});

console.log(`\n${checks} groups passed`);
