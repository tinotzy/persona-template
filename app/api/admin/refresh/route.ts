import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { CATALOG_TAG, DETAIL_TAG, SOURCE_TIMING_TAG } from "@/lib/data/cache-policy";
import { getDataset, invalidateDataset } from "@/lib/data/dataset";
import { clearLiveCache } from "@/lib/data/live";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/refresh
 * Drops every cache layer the catalogue has — in-process dataset, in-process
 * upstream cache, the platform data cache entries tagged for the catalogue and
 * the detail endpoint — and revalidates every rendered route. This is the only
 * path that forces an immediate upstream re-pull; ordinary traffic waits for the
 * daily background refresh. Useful after an import or an upstream edit.
 */
export async function POST() {
  try {
    invalidateDataset();
    clearLiveCache();
    revalidateTag(CATALOG_TAG);
    revalidateTag(DETAIL_TAG);
    revalidateTag(SOURCE_TIMING_TAG);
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
      { error: "refresh_failed", message: "Cache katalog nggak bisa dibangun ulang." },
      { status: 500 },
    );
  }
}
