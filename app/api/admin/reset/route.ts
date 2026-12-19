import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { invalidateDataset } from "@/lib/data/dataset";
import { StoreUnavailableError, resetOverrides } from "@/lib/data/overrides";

export const dynamic = "force-dynamic";

/** POST /api/admin/reset — drop the imported dataset and admin overrides. */
export async function POST() {
  try {
    const next = await resetOverrides();
    invalidateDataset();
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, updatedAt: next.updatedAt });
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      return NextResponse.json(
        { error: "store_unavailable", message: error.message },
        { status: 503 },
      );
    }
    console.error("[api/admin/reset] failed", error);
    return NextResponse.json(
      { error: "write_failed", message: "The reset could not be persisted." },
      { status: 500 },
    );
  }
}
