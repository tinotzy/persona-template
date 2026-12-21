import "server-only";

import { getCatalog, withDetails } from "@/lib/data/dataset";
import { runQuery } from "@/lib/data/query";
import type { AppId, CatalogQuery, CatalogResult, SortKey } from "@/lib/data/types";

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

const SORTS = new Set<SortKey>([
  "source",
  "title",
  "duration-asc",
  "duration-desc",
  "slots-desc",
]);

export async function loadCatalog(
  params: SearchParamsRecord,
  options: { lockedApp?: AppId; limit?: number } = {},
): Promise<CatalogResult> {
  const catalog = await getCatalog();
  const sortParam = firstParam(params.sort);
  const pageParam = Number(firstParam(params.page) ?? 1);

  const query: CatalogQuery = {
    q: firstParam(params.q),
    app: options.lockedApp ?? firstParam(params.app),
    ratio: firstParam(params.ratio),
    duration: firstParam(params.duration),
    slots: firstParam(params.slots),
    sort: sortParam && SORTS.has(sortParam as SortKey) ? (sortParam as SortKey) : "source",
    page: Number.isFinite(pageParam) ? pageParam : 1,
    limit: options.limit ?? 24,
    featuredOnly: firstParam(params.featured) === "1",
  };

  const result = runQuery(catalog, query);
  if (result.items.length === 0) return result;
  return { ...result, items: await withDetails(result.items) };
}
