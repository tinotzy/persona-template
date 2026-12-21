import { NextResponse } from "next/server";

import { getDataset, getRelatedTemplates, getTemplateById } from "@/lib/data/dataset";

export const dynamic = "force-dynamic";

/** GET /api/templates/:id — a single normalized record plus resolved relations. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  try {
    const template = await getTemplateById(id);
    if (!template) {
      return NextResponse.json(
        {
          error: "not_found",
          message: `No template with id “${id}” exists in this catalog snapshot.`,
        },
        { status: 404, headers: { "cache-control": "no-store" } },
      );
    }

    const [related, dataset] = await Promise.all([
      getRelatedTemplates(template, 6),
      getDataset(),
    ]);

    return NextResponse.json(
      {
        item: template,
        related,
        meta: {
          source: dataset.meta.mode,
          capturedAt: dataset.meta.capturedAt,
          upstream: dataset.meta.upstream,
        },
      },
      {
        headers: {
          "cache-control": "public, s-maxage=120, stale-while-revalidate=600",
        },
      },
    );
  } catch (error) {
    console.error("[api/templates/:id] failed", error);
    return NextResponse.json(
      { error: "lookup_failed", message: "The template could not be loaded." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}
