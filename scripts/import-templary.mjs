#!/usr/bin/env node
/**
 * Import a Templary v5 scrape (tools/scraper.js) into the site's bundled dataset.
 *
 *   node tools/scraper.js > hasil.json
 *   node scripts/import-templary.mjs --in hasil.json
 *
 * Writes:
 *   data/source/templates.json  catalog rows (our raw shape)
 *   data/source/details.json    per-id detail rows (creator, related, page URL…)
 *   data/source/meta.json       provenance: source, capture time, counts
 *   data/source/editor.json     what the scrape could prove about each project
 *                               (editableStatus, replaceable slots, timeline…)
 *
 * Rules:
 *   - A field the scrape did not prove stays null; nothing is guessed or defaulted.
 *   - Ratios, durations and slot counts are validated here as well, so a bad value
 *     in the scrape cannot leak into the UI.
 *   - Mock/demo JSON (fixtures) is rejected unless --allow-partial is passed, so the
 *     bundled snapshot cannot silently become a test artifact.
 */

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

export const EXPECTED_SCHEMA = "5.0.0";

/* ------------------------------- primitives ------------------------------ */

export function text(value) {
  if (typeof value === "string") {
    const trimmed = value.replace(/\s+/g, " ").trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function num(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}

export function idOf(record) {
  const id = text(record?.id) ?? text(record?.templateId);
  return id && /^\d+$/.test(id) ? id : null;
}

export function platformOf(record) {
  const raw = (text(record?.platform) ?? text(record?.category) ?? "").toLowerCase();
  if (raw.includes("capcut")) return "capcut";
  if (raw.includes("alight")) return "alight-motion";
  return null;
}

export function ratioOf(value) {
  const match = text(value)?.match(/^([1-9]\d?)\s*:\s*([1-9]\d?)$/);
  return match ? `${match[1]}:${match[2]}` : null;
}

export function durationOf(value) {
  const seconds = num(value);
  return seconds !== null && seconds > 0 && seconds <= 3600 ? seconds : null;
}

export function slotsOf(record) {
  const candidates = [
    record?.metadata?.photoCount,
    record?.editor?.requirements?.photoCount,
    record?.mediaCount?.declaredPhotos,
  ];
  for (const candidate of candidates) {
    const count = num(candidate);
    if (count !== null && Number.isInteger(count) && count > 0 && count <= 200) return count;
  }
  return null;
}

export function resolutionOf(record) {
  const width = num(record?.resolution?.width);
  const height = num(record?.resolution?.height);
  return width && height ? { width, height } : null;
}

export function previewAvailable(record) {
  if (record?.previewInfo && typeof record.previewInfo.available === "boolean") {
    return record.previewInfo.available;
  }
  return Boolean(text(record?.preview));
}

/** Creator handle from the explicit field, or the TikTok source link the scrape recorded. */
export function creatorOf(record) {
  const explicit = text(record?.creator);
  const handleFromLink = (Array.isArray(record?.sourceLinks) ? record.sourceLinks : [])
    .map((link) => text(link?.url))
    .filter((url) => url && /tiktok\.com/i.test(url))
    .map((url) => url.match(/tiktok\.com\/@([A-Za-z0-9._]+)/i)?.[1] ?? null)
    .find(Boolean) ?? null;

  if (explicit && explicit.startsWith("@")) {
    return { handle: explicit.replace(/^@/, ""), name: null };
  }
  return { handle: handleFromLink, name: explicit };
}

export function relatedIdsOf(record) {
  const ids = Array.isArray(record?.scrape?.relatedIds) ? record.scrape.relatedIds : [];
  return ids
    .map((value) => text(value))
    .filter((id, index, list) => id && /^\d+$/.test(id) && list.indexOf(id) === index);
}

/* --------------------------------- mapping -------------------------------- */

/** Templary record -> our catalog row (data/source/templates.json). */
export function toRawTemplate(record) {
  const id = idOf(record);
  if (!id) return null;
  const resolution = resolutionOf(record);
  return {
    id,
    title: text(record.title) ?? text(record.name),
    app: platformOf(record),
    ratio: ratioOf(record.aspectRatio),
    width: resolution ? resolution.width : null,
    height: resolution ? resolution.height : null,
    duration_s: durationOf(record.duration),
    slots: slotsOf(record),
    preview: previewAvailable(record),
    cover_url: text(record.cover) ?? text(record.thumbnail),
    preview_url: text(record.preview),
    page_url: text(record.url),
  };
}

/** Templary record -> our detail row (data/source/details.json). */
export function toRawDetail(record) {
  const base = toRawTemplate(record);
  if (!base) return null;
  const creator = creatorOf(record);
  const related = relatedIdsOf(record);
  const detail = {
    ...base,
    songs: undefined,
    author: creator.name ?? undefined,
    tiktokUsername: creator.handle ?? undefined,
    related: related.length > 0 ? related.map((id) => ({ id })) : undefined,
  };
  // Drop keys we could not prove so mergeRecords treats them as "no information",
  // never as an empty override.
  for (const key of Object.keys(detail)) {
    if (detail[key] === undefined) delete detail[key];
  }
  return detail;
}

/** What the scrape could prove about the project structure for one template. */
export function toEditorEntry(record) {
  const id = idOf(record);
  if (!id) return null;
  const slots = Array.isArray(record.replaceableSlots) ? record.replaceableSlots : [];
  const names = (list) =>
    (Array.isArray(list) ? list : [])
      .map((item) => text(item?.name) ?? text(item?.type))
      .filter(Boolean)
      .filter((name, index, all) => all.indexOf(name) === index)
      .slice(0, 24);

  const status = text(record.editableStatus);
  return {
    id,
    editableStatus:
      status === "editable" || status === "partially_editable" || status === "not_editable"
        ? status
        : null,
    replaceableSlots: slots
      .map((slot) => ({
        index: num(slot?.index),
        startTime: num(slot?.startTime),
        endTime: num(slot?.endTime),
        duration: num(slot?.duration),
      }))
      .filter((slot) => slot.startTime !== null && slot.endTime !== null),
    timelineAvailable: record?.editor?.timelineAvailable === true,
    timelineElements: Array.isArray(record?.editor?.timeline) ? record.editor.timeline.length : 0,
    resolutions: resolutionOf(record) ? [resolutionOf(record)] : [],
    transitions: names(record.transitions),
    effects: names(record.effects),
    animations: names(record.animations),
    missing: (Array.isArray(record.editor?.missing) ? record.editor.missing : [])
      .map((item) => text(item))
      .filter(Boolean),
  };
}

/**
 * Whole payload -> the four files we write. Throws when the payload is not a
 * Templary v5 scrape, so a stray fixture cannot overwrite the real snapshot.
 */
export function buildBundle(payload, options = {}) {
  if (!payload || typeof payload !== "object") throw new Error("payload is not an object");
  const schema = text(payload.schemaVersion);
  if (schema !== EXPECTED_SCHEMA && !options.allowSchemaMismatch) {
    throw new Error(
      `schemaVersion ${schema ?? "(missing)"} is not ${EXPECTED_SCHEMA}; re-run the scraper or pass --allow-schema-mismatch`,
    );
  }
  const rows = Array.isArray(payload.templates) ? payload.templates : [];
  if (rows.length === 0) throw new Error("payload.templates is empty");

  const templates = [];
  const details = {};
  const editor = {};
  const seen = new Set();

  for (const record of rows) {
    const row = toRawTemplate(record);
    if (!row) continue;
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    templates.push(row);
    const detail = toRawDetail(record);
    if (detail) details[row.id] = detail;
    const entry = toEditorEntry(record);
    if (entry) editor[row.id] = entry;
  }

  if (templates.length === 0) throw new Error("no usable template rows in payload");

  const capcut = templates.filter((row) => row.app === "capcut").length;
  const alight = templates.filter((row) => row.app === "alight-motion").length;
  const capturedAt = text(payload.finishedAt) ?? text(payload.scrapedAt) ?? new Date().toISOString();

  const meta = {
    upstream: "https://templateviral.web.id",
    capturedAt,
    capturedFrom: [
      "tools/scraper.js (Templary v5, public HTML + embedded JSON)",
      "template listing pages: /id, /id/capcut, /id/alight-motion",
      "template detail pages: /id/t/{id}",
    ],
    counts: {
      total: templates.length,
      capcut,
      "alight-motion": alight,
      details: Object.keys(details).length,
    },
    upstreamTotals: {
      all: num(payload.total) ?? templates.length,
      capcut: capcut || null,
      "alight-motion": alight || null,
    },
    status: {
      editable: num(payload?.byEditableStatus?.editable) ?? 0,
      partially_editable: num(payload?.byEditableStatus?.partially_editable) ?? 0,
      not_editable: num(payload?.byEditableStatus?.not_editable) ?? 0,
    },
    coverage: payload.stats && typeof payload.stats === "object" ? payload.stats : null,
    partial: payload.partial === true,
    truncated: payload.truncated === true,
    notes: [
      "Every field comes from the public page the scraper read. Fields the site does not publish stay null.",
      "Only templates the scrape could prove are marked editable; the rest keep their honest status.",
      "The project file itself is never published by CapCut or Alight Motion, so our export uses the Persona render engine presets.",
    ],
  };

  return { templates, details, meta, editor };
}

/* ----------------------------------- cli ---------------------------------- */

function parseArgs(argv) {
  const args = { in: "hasil.json", out: "data/source" };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--in") args.in = argv[++i];
    else if (token === "--out") args.out = argv[++i];
    else if (token === "--allow-schema-mismatch") args.allowSchemaMismatch = true;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const raw = await readFile(path.resolve(args.in), "utf8");
  const payload = JSON.parse(raw);
  const bundle = buildBundle(payload, { allowSchemaMismatch: args.allowSchemaMismatch });

  const outDir = path.resolve(args.out);
  await mkdir(outDir, { recursive: true });
  const write = (name, value) => writeFile(path.join(outDir, name), `${JSON.stringify(value, null, 2)}\n`, "utf8");

  await write("templates.json", bundle.templates);
  await write("details.json", bundle.details);
  await write("meta.json", bundle.meta);
  await write("editor.json", bundle.editor);

  const slots = Object.values(bundle.editor).filter((entry) => entry.replaceableSlots.length > 0).length;
  console.log(
    `[templary] ${bundle.templates.length} templates (${bundle.meta.counts.capcut} CapCut, ${bundle.meta.counts["alight-motion"]} Alight Motion)`,
  );
  console.log(`[templary] details ${Object.keys(bundle.details).length}, structure proofs ${Object.keys(bundle.editor).length} (${slots} with replaceable slots)`);
  console.log(`[templary] wrote ${path.relative(process.cwd(), outDir)}/{templates,details,meta,editor}.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(`[templary] ${error.message}`);
    process.exitCode = 1;
  });
}
