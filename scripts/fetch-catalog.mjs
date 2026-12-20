#!/usr/bin/env node
/**
 * Refresh the bundled catalog from the public template index.
 *
 *   node scripts/fetch-catalog.mjs                     # catalog only → data/source
 *   node scripts/fetch-catalog.mjs --limit 120         # cap the number of records
 *   node scripts/fetch-catalog.mjs --details 24        # also fetch 24 detail payloads
 *   node scripts/fetch-catalog.mjs --app capcut        # single application
 *   node scripts/fetch-catalog.mjs --out output/raw
 *
 * No dependencies: uses the global fetch available in Node 18+.
 * Only documented public endpoints are read. Nothing is fabricated.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const UPSTREAM = (process.env.PERSONA_UPSTREAM || "https://templateviral.web.id").replace(/\/+$/, "");
const USER_AGENT = "PersonaTemplate/1.0 (+https://github.com/tinotzy/persona-template)";
const PAGE_SIZE = 60;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i += 1;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const outDir = path.resolve(typeof args.out === "string" ? args.out : "data/source");
const maxRecords = args.limit ? Number(args.limit) : Infinity;
const app = typeof args.app === "string" ? args.app : null;
const detailLimit = args.details === true ? 24 : Number(args.details || 0);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestJson(url, retries = 3) {
  let lastError;
  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { accept: "application/json", "user-agent": USER_AGENT },
      });
      if (response.status === 404 || response.status === 403) {
        throw new Error(`upstream refused ${url} (${response.status})`);
      }
      if (!response.ok) throw new Error(`upstream responded ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      await sleep(1200 * (attempt + 1));
    }
  }
  throw lastError;
}

async function readExisting(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

async function fetchCatalog() {
  const items = [];
  const seen = new Set();
  let offset = 0;
  let total = null;
  let page = 0;

  while (items.length < maxRecords) {
    const query = new URLSearchParams({ kind: "all", limit: String(PAGE_SIZE), offset: String(offset) });
    if (app) query.set("app", app);

    const data = await requestJson(`${UPSTREAM}/api/templates?${query.toString()}`);
    const batch = Array.isArray(data.items) ? data.items : [];
    if (typeof data.counts?.all === "number" && data.counts.all > 0) total = data.counts.all;

    for (const record of batch) {
      const id = record?.id != null ? String(record.id) : null;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push(record);
    }

    page += 1;
    console.log(`  page ${page}: +${batch.length} → ${items.length}${total ? ` / ${total}` : ""}`);
    if (items.length >= maxRecords) break;

    if (!batch.length) break;

    // Some upstream builds omit `next` even though `offset` paging still
    // works, so a missing cursor must not cap the capture at one page.
    const nextOffset = Number(data.next);
    if (Number.isFinite(nextOffset) && nextOffset > offset) {
      offset = nextOffset;
    } else if (batch.length >= PAGE_SIZE) {
      offset += PAGE_SIZE;
    } else {
      break;
    }
    await sleep(250);
  }

  return { items: items.slice(0, maxRecords === Infinity ? undefined : maxRecords), total };
}

function mergeDetails(previous, fetched) {
  return { ...(previous || {}), ...(fetched || {}) };
}

async function main() {
  console.log(`[persona] source: ${UPSTREAM}${app ? ` (app=${app})` : ""}`);
  await mkdir(outDir, { recursive: true });

  const templatesPath = path.join(outDir, "templates.json");
  const detailsPath = path.join(outDir, "details.json");
  const metaPath = path.join(outDir, "meta.json");

  const { items, total } = await fetchCatalog();
  if (items.length === 0) {
    console.error("[persona] upstream returned no records — nothing written.");
    process.exitCode = 1;
    return;
  }

  let details = {};
  if (detailLimit > 0) {
    const previous = await readExisting(detailsPath);
    console.log(`[persona] fetching ${Math.min(detailLimit, items.length)} detail payloads…`);
    for (const record of items.slice(0, detailLimit)) {
      const id = String(record.id);
      try {
        details[id] = await requestJson(`${UPSTREAM}/api/t/${encodeURIComponent(id)}`);
        process.stdout.write(".");
      } catch (error) {
        process.stdout.write("x");
        console.warn(`\n  detail ${id} failed: ${error.message}`);
      }
      await sleep(150);
    }
    details = mergeDetails(previous, details);
    process.stdout.write("\n");
  } else {
    const previous = await readExisting(detailsPath);
    if (previous) details = previous;
  }

  const counts = {
    capcut: items.filter((record) => record.app === "capcut").length,
    "alight-motion": items.filter((record) => record.app === "alight-motion").length,
    total: items.length,
    details: Object.keys(details).length,
  };

  await writeFile(templatesPath, `${JSON.stringify(items, null, 0).replaceAll("},{", "},\n{")}\n`, "utf8");
  if (Object.keys(details).length > 0) {
    await writeFile(detailsPath, `${JSON.stringify(details, null, 1)}\n`, "utf8");
  }
  await writeFile(
    metaPath,
    `${JSON.stringify(
      {
        upstream: UPSTREAM,
        capturedAt: new Date().toISOString(),
        capturedFrom: [
          `/api/templates?kind=all&limit=${PAGE_SIZE}&offset=N${app ? `&app=${app}` : ""}`,
          ...(detailLimit > 0 ? ["/api/t/{id} detail payloads"] : []),
        ],
        counts,
        upstreamTotals: {
          all: total,
          capcut: counts.capcut,
          "alight-motion": counts["alight-motion"],
        },
        notes: [
          "Records are verbatim responses from the public template index.",
          "Refresh with: node scripts/fetch-catalog.mjs --details 24",
        ],
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(`[persona] wrote ${items.length} templates, ${Object.keys(details).length} details → ${outDir}`);
}

main().catch((error) => {
  console.error(`[persona] failed: ${error.message}`);
  process.exitCode = 1;
});
