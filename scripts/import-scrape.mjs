#!/usr/bin/env node
/**
 * Import scrape.py output into the site's data source.
 *
 *   python3 scrape.py --out output
 *   node scripts/import-scrape.mjs output
 *
 * Accepts a directory containing any of:
 *   templates.json   raw /api/templates array (preferred)
 *   details.json     id → detail payload map (optional)
 *   templates.csv    scrape.py's merged rows (used when templates.json is absent)
 *
 * Writes data/source/{templates,details,meta}.json, which is exactly what the
 * running app reads. No network access, no fabrication: records are copied
 * verbatim (CSV rows are mapped back onto the API field names).
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2).filter((token) => !token.startsWith("--"));
const flags = new Set(process.argv.slice(2).filter((token) => token.startsWith("--")));
const inputDir = path.resolve(args[0] ?? "output");
const outDir = path.resolve(args[1] ?? "data/source");

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

/** Minimal RFC-4180-ish CSV parser (handles quotes, escaped quotes, CRLF). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length === 0) return [];
  const header = rows[0].map((entry) => entry.trim());
  return rows.slice(1).map((cells) => {
    const record = {};
    header.forEach((key, index) => {
      record[key] = cells[index] ?? "";
    });
    return record;
  });
}

function numberOrString(value) {
  if (value === "" || value === undefined || value === null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && String(numeric) === String(value).trim() ? numeric : value;
}

/** Map a CSV row (scrape.py merge output) back onto API field names. */
function csvRowToRecord(row) {
  const ids = String(row.related_ids || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const songs = String(row.songs || "")
    .split("|")
    .map((entry) => entry.trim())
    .filter(Boolean);

  return {
    id: String(row.id ?? "").trim(),
    title: row.title || null,
    app: row.app || null,
    ratio: row.ratio || null,
    width: numberOrString(row.width),
    height: numberOrString(row.height),
    duration_s: numberOrString(row.duration_s),
    slots: numberOrString(row.slots),
    tier: row.tier || null,
    ai: String(row.ai).toLowerCase() === "true",
    preview: Boolean(row.preview_url),
    tiktokUsername: row.tiktok_username || null,
    author: row.author || null,
    songs,
    related: ids.map((id) => ({ id })),
    page_url: row.page_url || null,
    cover_url: row.cover_url || null,
    preview_url: row.preview_url || null,
  };
}

async function main() {
  const templatesRaw = await readJson(path.join(inputDir, "templates.json"));
  const detailsRaw = (await readJson(path.join(inputDir, "details.json"))) ?? {};
  let csvRecords = null;

  // A Templary v5 payload has a different shape (platform/duration/editor.*), so it
  // must not be copied verbatim or it would leak unnormalised rows into the snapshot.
  if (templatesRaw && typeof templatesRaw === "object" && "schemaVersion" in templatesRaw) {
    console.error(
      "[persona] this looks like a Templary v5 scrape — run: node scripts/import-templary.mjs --in <hasil.json>",
    );
    process.exitCode = 1;
    return;
  }

  if (!templatesRaw) {
    try {
      const csv = await readFile(path.join(inputDir, "templates.csv"), "utf8");
      csvRecords = parseCsv(csv).filter((row) => row.id);
      console.log(`[persona] templates.json missing — parsed ${csvRecords.length} CSV rows instead.`);
    } catch {
      // handled below
    }
  }

  const records = [];
  const seen = new Set();

  const push = (record) => {
    if (!record || record.id === undefined || record.id === null) return;
    const id = String(record.id).trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    records.push({ ...record, id });
  };

  if (Array.isArray(templatesRaw)) {
    templatesRaw.forEach(push);
  } else if (templatesRaw && Array.isArray(templatesRaw.templates)) {
    templatesRaw.templates.forEach(push);
  } else if (csvRecords) {
    csvRecords.forEach((row) => push(csvRowToRecord(row)));
  }

  const details = {};
  if (detailsRaw && typeof detailsRaw === "object" && !Array.isArray(detailsRaw)) {
    for (const [key, value] of Object.entries(detailsRaw)) {
      if (!value || typeof value !== "object") continue;
      const id = value.id != null ? String(value.id) : key;
      if (value.error) {
        console.warn(`  skipping failed detail ${id}: ${value.error}`);
        continue;
      }
      details[id] = value;
      if (!seen.has(id)) {
        // The detail payload is a complete record; promote it into the catalog.
        seen.add(id);
        records.push({ ...value, id });
      }
    }
  }

  if (records.length === 0) {
    console.error(
      `[persona] no records found in ${inputDir}. Expected templates.json, details.json or templates.csv.`,
    );
    process.exitCode = 1;
    return;
  }

  const counts = {
    capcut: records.filter((record) => record.app === "capcut").length,
    "alight-motion": records.filter((record) => record.app === "alight-motion").length,
    total: records.length,
    details: Object.keys(details).length,
  };

  await mkdir(outDir, { recursive: true });

  const serialized = `${JSON.stringify(records, null, 0).replaceAll("},{", "},\n{")}\n`;
  await writeFile(path.join(outDir, "templates.json"), serialized, "utf8");

  if (Object.keys(details).length > 0) {
    await writeFile(
      path.join(outDir, "details.json"),
      `${JSON.stringify(details, null, 1)}\n`,
      "utf8",
    );
  } else if (!flags.has("--keep-details")) {
    console.log("[persona] no details.json found — existing detail file left untouched.");
  }

  await writeFile(
    path.join(outDir, "meta.json"),
    `${JSON.stringify(
      {
        upstream: "https://templateviral.web.id",
        capturedAt: new Date().toISOString(),
        capturedFrom: [`scrape.py import from ${path.relative(process.cwd(), inputDir) || "."}`],
        counts,
        upstreamTotals: {
          all: counts.total,
          capcut: counts.capcut,
          "alight-motion": counts["alight-motion"],
        },
        notes: [
          "Imported from scrape.py artefacts; records kept verbatim.",
          "Re-run with: node scripts/import-scrape.mjs <scrape-output-dir>",
        ],
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(
    `[persona] imported ${counts.total} templates (${counts.capcut} CapCut / ${counts["alight-motion"]} Alight Motion) and ${counts.details} details → ${outDir}`,
  );
  console.log("[persona] restart the dev server (or redeploy) to pick up the new snapshot.");
}

main().catch((error) => {
  console.error(`[persona] import failed: ${error.message}`);
  process.exitCode = 1;
});
