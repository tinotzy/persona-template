#!/usr/bin/env node
/**
 * build-import-payload.mjs — one file the admin import accepts, built from data/source.
 *
 * `scripts/import-templary.mjs` writes four files (templates, details, meta, editor) and
 * the admin area accepts a single combined document. That gap was the only reason the
 * per-slot timing from a real scrape could not reach production without a redeploy, so
 * this script closes it:
 *
 *   node scripts/build-import-payload.mjs --in data/source --out import.json
 *
 * The result is exactly `{ templates, details, capturedAt, editor }`, which
 * `app/api/admin/import/route.ts` reads and `lib/data/validate.ts` validates. Nothing is
 * invented: whatever is missing from the input is simply left out, and the script says so.
 *
 * Flags:
 *   --in <dir>      directory holding templates.json / details.json / meta.json / editor.json
 *   --out <file>    payload to write (default: import.json)
 *   --limit <n>     keep only the first n templates (for a small, reviewable sample)
 *   --print         write the payload to stdout instead of a file
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`${path.basename(file)} is not valid JSON: ${error.message}`);
  }
}

function parseArgs(argv) {
  const args = { in: "data/source", out: "import.json", limit: 0, print: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--in") args.in = argv[++index];
    else if (token === "--out") args.out = argv[++index];
    else if (token === "--limit") args.limit = Number(argv[++index]) || 0;
    else if (token === "--print") args.print = true;
  }
  return args;
}

/** How many proofs actually carry a usable range — the number the workbench can use. */
export function readableProofs(editor) {
  if (!editor || typeof editor !== "object") return 0;
  let count = 0;
  for (const entry of Object.values(editor)) {
    const slots = entry && typeof entry === "object" ? entry.replaceableSlots : null;
    if (!Array.isArray(slots)) continue;
    const usable = slots.some(
      (slot) =>
        slot &&
        typeof slot.startTime === "number" &&
        typeof slot.endTime === "number" &&
        slot.endTime > slot.startTime,
    );
    if (usable) count += 1;
  }
  return count;
}

/**
 * Combine the four snapshot files into the one document the admin import accepts.
 * Pure, so the checks can build payloads without touching the filesystem.
 */
export function buildPayload({ templates, details, meta, editor, limit = 0, now = null }) {
  if (!Array.isArray(templates) || templates.length === 0) {
    throw new Error("templates must be a non-empty array of records");
  }

  const limited = limit > 0 ? templates.slice(0, limit) : templates;
  const keptIds = new Set(limited.map((record) => String(record?.id ?? "")));

  // Details and proofs are only useful for the records that survived --limit.
  const keptDetails = {};
  for (const [id, record] of Object.entries(details ?? {})) {
    if (keptIds.has(String(id))) keptDetails[id] = record;
  }

  const keptEditor = {};
  for (const [id, record] of Object.entries(editor ?? {})) {
    if (keptIds.has(String(id))) keptEditor[id] = record;
  }

  return {
    templates: limited,
    details: keptDetails,
    capturedAt:
      (typeof meta?.capturedAt === "string" && meta.capturedAt) ||
      now ||
      new Date().toISOString(),
    ...(Object.keys(keptEditor).length > 0 ? { editor: keptEditor } : {}),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dir = path.resolve(args.in);

  const templatesFile = await readJson(path.join(dir, "templates.json"));
  const detailsFile = await readJson(path.join(dir, "details.json"));
  const metaFile = await readJson(path.join(dir, "meta.json"));
  const editorFile = await readJson(path.join(dir, "editor.json"));

  if (!Array.isArray(templatesFile) || templatesFile.length === 0) {
    throw new Error(
      `No templates.json with an array of records in ${args.in}. Run scripts/import-templary.mjs first.`,
    );
  }

  const payload = buildPayload({
    templates: templatesFile,
    details: detailsFile,
    meta: metaFile,
    editor: editorFile,
    limit: args.limit,
  });
  const editor = payload.editor ?? {};

  const json = `${JSON.stringify(payload, null, 2)}\n`;

  if (args.print) {
    process.stdout.write(json);
  } else {
    const out = path.resolve(args.out);
    // A first run into a fresh directory should not fail on a missing parent.
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, json);
    console.error(`[payload] wrote ${path.relative(process.cwd(), out)} (${(json.length / 1024).toFixed(1)} kB)`);
  }

  const proofCount = Object.keys(editor).length;
  const usable = readableProofs(editor);
  console.error(
    `[payload] templates ${payload.templates.length}, details ${Object.keys(payload.details).length}, proofs ${proofCount} (${usable} with a usable slot range)`,
  );
  if (proofCount === 0) {
    console.error(
      "[payload] no editor.json in the input: the import will fill the catalog but the workbench keeps even pacing.",
    );
  } else if (usable === 0) {
    console.error(
      "[payload] editor.json has entries but none carry startTime/endTime, so no pacing will come from it.",
    );
  }
}

main().catch((error) => {
  console.error(`[payload] ${error.message}`);
  process.exitCode = 1;
});
