import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { getDataset, invalidateDataset } from "@/lib/data/dataset";
import { clearLiveCache } from "@/lib/data/live";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/refresh
 * Drops the in-process dataset cache, clears the live upstream cache and
 * revalidates every rendered route. Useful after an import or an upstream edit.
 */
export async function POST() {
  try {
    invalidateDataset();
    clearLiveCache();
    revalidatePath("/", "layout");

    const dataset = await getDataset();

    return NextResponse.json({
      ok: true,
      mode: dataset.meta.mode,
      records: dataset.meta.recordCount,
      capturedAt: dataset.meta.capturedAt,
    });
  } catch (error) {
    console.error("[api/admin/refresh] failed", error);
    return NextResponse.json(
      { error: "refresh_failed", message: "The catalog cache could not be rebuilt." },
      { status: 500 },
    );
  }
}
