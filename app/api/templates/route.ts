import { NextResponse } from "next/server";

import { getCatalog, getDataset, withDetails } from "@/lib/data/dataset";
import { DEFAULT_LIMIT, pickRandom, runQuery } from "@/lib/data/query";
import type { CatalogQuery, SortKey } from "@/lib/data/types";

export const dynamic = "force-dynamic";

const SORTS = new Set<SortKey>([
  "source",
  "title",
  "duration-asc",
  "duration-desc",
  "slots-desc",
]);

/**
 * GET /api/templates
 *   q, app, ratio, duration, slots, sort, page, limit, featured, random
 *
 * Answers only from the loaded dataset (bundled snapshot, admin import or the
 * live upstream proxy). No synthetic records, ever.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const dataset = await getDataset();
    const catalog = await getCatalog();

    const meta = {
      source: dataset.meta.mode,
      upstream: dataset.meta.upstream,
      capturedAt: dataset.meta.capturedAt,
      recordCount: catalog.length,
      upstreamTotal: dataset.meta.upstreamTotal,
    };

    if (searchParams.get("random") === "1") {
      const requested = Number(searchParams.get("limit") ?? 1);
      const limit = Math.min(Math.max(Number.isFinite(requested) ? requested : 1, 1), 12);
      return NextResponse.json(
        { items: pickRandom(catalog, limit), total: catalog.length, meta },
        { headers: { "cache-control": "no-store" } },
      );
    }

    const sortParam = (searchParams.get("sort") ?? "source") as SortKey;
    const query: CatalogQuery = {
      q: searchParams.get("q") ?? undefined,
      app: searchParams.get("app") ?? undefined,
      ratio: searchParams.get("ratio") ?? undefined,
      duration: searchParams.get("duration") ?? undefined,
      slots: searchParams.get("slots") ?? undefined,
      sort: SORTS.has(sortParam) ? sortParam : "source",
      page: Number(searchParams.get("page") ?? 1) || 1,
      limit: Number(searchParams.get("limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT,
      featuredOnly: searchParams.get("featured") === "1",
    };

    const result = runQuery(catalog, query);
    const items = await withDetails(result.items);

    return NextResponse.json(
      { ...result, items, meta },
      {
        headers: {
          "cache-control": "public, s-maxage=30, stale-while-revalidate=300",
        },
      },
    );
  } catch (error) {
    console.error("[api/templates] failed", error);
    return NextResponse.json(
      {
        error: "catalog_unavailable",
        message: "The template catalog could not be read. Try again shortly.",
        items: [],
        total: 0,
      },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}
