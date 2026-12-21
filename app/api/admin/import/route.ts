import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { invalidateDataset } from "@/lib/data/dataset";
import { StoreUnavailableError, patchOverrides } from "@/lib/data/overrides";
import { validateImportPayload } from "@/lib/data/validate";

export const dynamic = "force-dynamic";

/** POST /api/admin/import — replace the active dataset with a validated import. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "invalid_json",
        message: "Payload-nya bukan JSON yang valid. Ekspor templates.json / details.json dari tools/scraper.js lalu tempel di sini.",
      },
      { status: 400 },
    );
  }

  const validation = validateImportPayload(body);
  if (!validation.ok) {
    return NextResponse.json(
      { error: "invalid_dataset", message: validation.errors.join(" "), errors: validation.errors },
      { status: 422 },
    );
  }

  try {
    const next = await patchOverrides({
      dataset: {
        templates: validation.templates,
        details: validation.details,
        capturedAt: validation.capturedAt,
        editorProofs: validation.editorProofs,
      },
    });
    invalidateDataset();
    revalidatePath("/", "layout");

    return NextResponse.json({
      ok: true,
      imported: {
        templates: validation.templates.length,
        details: Object.keys(validation.details).length,
        proofs: Object.keys(validation.editorProofs).length,
        capturedAt: validation.capturedAt,
      },
      warnings: validation.warnings,
      updatedAt: next.updatedAt,
    });
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      return NextResponse.json(
        { error: "store_unavailable", message: error.message },
        { status: 503 },
      );
    }
    console.error("[api/admin/import] failed", error);
    return NextResponse.json(
      { error: "write_failed", message: "Impor nggak bisa disimpan." },
      { status: 500 },
    );
  }
}
