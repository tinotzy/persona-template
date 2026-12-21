// Explicit .ts so the pure checks in scripts/ can import this module with node.
import { normalizeTemplate } from "./normalize.ts";
import type { RawRecord, Template } from "./types";

/**
 * Detail enrichment for catalog records.
 *
 * The public index publishes the creator, song credit and related templates only on
 * the per-record detail endpoint, so a catalog row alone has them as `null`. Grids
 * used to show those blanks even though a detail read would fill them.
 *
 * This module decides *which* rows are worth a detail read (only rows that are
 * actually rendered) and merges a detail payload back onto its catalog row. It
 * refuses to invent anything: a missing or failed read leaves the row untouched,
 * and fields the detail does not publish keep whatever the catalog already said.
 */

/** Upper bound on detail reads per render, so one page view stays cheap. */
export const ENRICH_LIMIT = 24;

/** Parallel detail reads. The upstream is a small site; eight is polite. */
export const ENRICH_CONCURRENCY = 10;

/** A row is worth a detail read when nobody has filled its creator or relations yet. */
export function needsDetail(template: Template): boolean {
  if (template.hidden) return false;
  if (template.detailSynced) return false;
  if (template.relationOnly) return false;
  return template.creatorHandle === null && template.creatorName === null && template.relatedIds.length === 0;
}

/** In-render selection: keep the rendered order, cap the work, skip duplicates. */
export function selectEnrichTargets(templates: Template[], limit = ENRICH_LIMIT): Template[] {
  const targetIds: string[] = [];
  const seen = new Set<string>();
  for (const template of templates) {
    if (seen.has(template.id) || !needsDetail(template)) continue;
    seen.add(template.id);
    targetIds.push(template.id);
    if (targetIds.length >= limit) break;
  }
  const wanted = new Set(targetIds);
  const emitted = new Set<string>();
  const picked: Template[] = [];
  for (const template of templates) {
    if (!wanted.has(template.id) || emitted.has(template.id)) continue;
    emitted.add(template.id);
    picked.push(template);
  }
  return picked;
}

/**
 * Merge a detail payload onto its catalog row. Catalog identity (id, order, editorial
 * flags) always wins; the detail only fills fields it actually publishes.
 */
export function applyDetail(
  template: Template,
  detail: RawRecord | null,
  upstream: string,
): Template {
  if (!detail) return template;
  const normalized = normalizeTemplate(detail, { upstream, order: template.order });
  if (!normalized) return template;

  return {
    ...normalized,
    id: template.id,
    order: template.order,
    title: normalized.title ?? template.title,
    app: template.app ?? normalized.app,
    ratio: normalized.ratio ?? template.ratio,
    width: normalized.width ?? template.width,
    height: normalized.height ?? template.height,
    durationS: normalized.durationS ?? template.durationS,
    slots: normalized.slots ?? template.slots,
    coverUrl: normalized.coverUrl ?? template.coverUrl,
    previewUrl: normalized.previewUrl ?? template.previewUrl,
    pageUrl: normalized.pageUrl ?? template.pageUrl,
    featured: template.featured,
    hidden: template.hidden,
    relationOnly: false,
    detailSynced: true,
    // Keep a catalog-level relation list when the detail does not publish one.
    relatedIds: normalized.relatedIds.length > 0 ? normalized.relatedIds : template.relatedIds,
    songs: normalized.songs.length > 0 ? normalized.songs : template.songs,
  };
}

/** Order-preserving map with a hard concurrency cap. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const size = Math.max(1, Math.min(limit, items.length || 1));
  const results = new Array<R>(items.length);
  let cursor = 0;

  const worker = async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await mapper(items[index] as T);
    }
  };

  await Promise.all(Array.from({ length: size }, worker));
  return results;
}

/**
 * Fill creator/song/relation data for the rows that are about to be rendered.
 * Failed reads are swallowed on purpose: the row keeps its honest empty state.
 */
export async function enrichTemplates(
  templates: Template[],
  options: {
    load: (id: string) => Promise<RawRecord | null>;
    upstream: string;
    limit?: number;
    concurrency?: number;
  },
): Promise<Template[]> {
  const targets = selectEnrichTargets(templates, options.limit ?? ENRICH_LIMIT);
  if (targets.length === 0) return templates;

  const details = await mapWithConcurrency(
    targets,
    options.concurrency ?? ENRICH_CONCURRENCY,
    async (template) => {
      try {
        return await options.load(template.id);
      } catch {
        return null;
      }
    },
  );

  const enriched = new Map<string, Template>();
  targets.forEach((template, index) => {
    const next = applyDetail(template, details[index] ?? null, options.upstream);
    if (next !== template) enriched.set(template.id, next);
  });
  if (enriched.size === 0) return templates;

  return templates.map((template) => enriched.get(template.id) ?? template);
}
