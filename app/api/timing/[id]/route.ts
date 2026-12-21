import { NextResponse } from "next/server";

import { configuredMode, getDataset } from "@/lib/data/dataset";
import { resolveProofTiming } from "@/lib/data/editor-proofs";
import { fetchSourceTiming } from "@/lib/data/live";
import { bundledEditorProofs } from "@/lib/data/snapshot";
import type { Template } from "@/lib/data/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/timing/[id]
 *
 * Does any source publish a per-slot schedule for this template? Two are tried,
 * in order of authority:
 *
 *   1. the proofs an operator imported through the admin area (they can change
 *      between two requests, so their answers are cached briefly);
 *   2. `data/source/editor.json` — the timing our own scrape read off the project
 *      structure. No network, works in every data mode.
 *   3. the template's own page, when the deployment runs in live mode.
 *
 * Returns `{ timing: { durations, bucket, startS, endS }, source }` when one of
 * them provably has it, and `{ timing: null }` otherwise. The workbench prints
 * the answer either way, so "we could not read a schedule" is visible instead of
 * looking like a missing feature.
 *
 * The read is cached in the platform data cache for a day (tagged
 * `upstream-source-timing`), so one page read answers every visitor of a record.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let template: Template | undefined;
  let storeProofs: Record<string, unknown> = {};
  let storeMode = false;
  try {
    const data = await getDataset();
    template = data.byId.get(String(id));
    storeProofs = data.editorProofs;
    storeMode = data.meta.mode === "store";
  } catch (error) {
    console.error("[api/timing] dataset read failed", error);
    return NextResponse.json(
      { error: "dataset_unavailable", message: "Katalog belum bisa dibaca." },
      { status: 503 },
    );
  }

  if (!template || template.hidden) {
    return NextResponse.json(
      { error: "not_found", message: "Record ini nggak ada di katalog." },
      { status: 404 },
    );
  }

  const expected = { slots: template.slots, durationS: template.durationS };

  // 1. Imported proofs first, then the bundled scrape. Neither costs a request.
  const proof = resolveProofTiming(storeProofs, bundledEditorProofs, template.id, expected);
  if (proof) {
    return NextResponse.json(
      {
        id: template.id,
        slots: template.slots,
        detailSynced: template.detailSynced,
        timing: proof.timing,
        source: proof.source,
        reason: null,
      },
      {
        headers: {
          // An imported proof can change the moment somebody re-imports, so it is
          // cached for minutes rather than a day. The bundled one only moves with a
          // deploy and keeps the long window.
          "cache-control":
            proof.source === "store"
              ? "public, s-maxage=120, stale-while-revalidate=600"
              : "public, s-maxage=86400, stale-while-revalidate=604800",
        },
      },
    );
  }

  // 2. The page itself, which only live mode can reach.
  const timing =
    configuredMode === "live" ? await fetchSourceTiming(template.pageUrl, expected) : null;

  return NextResponse.json(
    {
      id: template.id,
      slots: template.slots,
      detailSynced: template.detailSynced,
      timing,
      source: timing ? "page" : null,
      reason: timing
        ? null
        : configuredMode === "live"
          ? "Halaman sumbernya nggak menerbitkan timing per slot yang bisa dipakai."
          : "Mode data ini nggak membaca halaman sumber.",
    },
    {
      headers: {
        // Store-mode answers move with an import; live answers move with the source.
        "cache-control": storeMode
          ? "public, s-maxage=120, stale-while-revalidate=600"
          : "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
