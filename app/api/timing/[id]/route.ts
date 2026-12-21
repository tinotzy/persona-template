import { NextResponse } from "next/server";

import { configuredMode, getDataset } from "@/lib/data/dataset";
import { fetchSourceTiming } from "@/lib/data/live";
import type { Template } from "@/lib/data/types";

export const dynamic = "force-dynamic";

/**
 * GET /api/timing/[id]
 *
 * Does the template's own page publish a per-slot schedule? Returns
 * `{ timing: { durations, bucket, startS, endS } }` when it provably does, and
 * `{ timing: null }` when the page is silent, unreadable or contradicts the
 * catalog row. The workbench prints the answer either way, so "we could not read
 * a schedule" is visible instead of looking like a missing feature.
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
  try {
    const data = await getDataset();
    template = data.byId.get(String(id));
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

  // Snapshot and admin-import modes never reach upstream; they answer instantly.
  const timing =
    configuredMode === "live"
      ? await fetchSourceTiming(template.pageUrl, {
          slots: template.slots,
          durationS: template.durationS,
        })
      : null;

  return NextResponse.json(
    {
      id: template.id,
      slots: template.slots,
      detailSynced: template.detailSynced,
      timing,
      reason: timing
        ? null
        : configuredMode === "live"
          ? "Halaman sumbernya nggak menerbitkan timing per slot yang bisa dipakai."
          : "Mode data ini nggak membaca halaman sumber.",
    },
    {
      headers: {
        "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
