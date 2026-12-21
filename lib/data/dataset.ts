import "server-only";

import { cache } from "react";

import {
  mergeRecords,
  normalizeTemplate,
  readArray,
  readId,
} from "@/lib/data/normalize";
import { fetchLiveDetail, fetchLiveCatalog } from "@/lib/data/live";
import { applyDetail, enrichTemplates, ENRICH_LIMIT } from "@/lib/data/enrich";
import { createDetailCache } from "@/lib/data/detail-cache";
import { readOverrides } from "@/lib/data/overrides";
import { bundledDetails, bundledTemplates, editorial, snapshotMeta } from "@/lib/data/snapshot";
import type {
  Dataset,
  DataMode,
  Overrides,
  RawRecord,
  Template,
} from "@/lib/data/types";
import { SITE } from "@/lib/site";

const configuredMode: "snapshot" | "live" =
  process.env.PERSONA_DATA_SOURCE === "live" ? "live" : "snapshot";

let moduleCache: { value: Dataset; at: number } | null = null;

/**
 * Detail payloads read during this instance's lifetime. Long-lived on purpose: it is
 * what lets enrichment walk deeper into the catalog instead of re-reading the same
 * top rows after every rebuild (see lib/data/detail-cache.ts).
 */
const detailPayloads = createDetailCache<RawRecord>({ ttlMs: 30 * 60 * 1000, max: 600 });

function cacheTtl(): number {
  return configuredMode === "live" ? 4 * 60 * 1000 : 20 * 1000;
}

function sanitizeMessage(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 160);
  return "unknown error";
}

/**
 * Next signals "this route cannot be static because it used no-store" by throwing a
 * DynamicServerError. That is not an upstream outage, so it must never be swallowed
 * here — swallowing it during a prerender would bake the bundled snapshot into the
 * static HTML and leave the page stuck in fallback mode.
 */
function isDynamicUsageError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { digest?: unknown }).digest === "DYNAMIC_SERVER_USAGE"
  );
}

/** A failed live read is retried quickly instead of pinning the snapshot for minutes. */
const DEGRADED_TTL_MS = 20 * 1000;

async function buildDataset(): Promise<Dataset> {
  const overrides: Overrides = await readOverrides();

  let rawTemplates: RawRecord[] = bundledTemplates;
  let rawDetails: Record<string, RawRecord> = bundledDetails;
  let mode: DataMode = "snapshot";
  let capturedAt: string | null = snapshotMeta.capturedAt;
  let upstreamTotal: number | null = snapshotMeta.upstreamTotals.all;
  let degraded = false;
  let notice: string | null = null;
  // Proofs that arrived with an admin import. Bundled proofs live in snapshot.ts and
  // are read by the timing route as a fallback, so they are not copied here.
  let editorProofs: Record<string, unknown> = {};

  if (overrides.dataset) {
    rawTemplates = overrides.dataset.templates;
    rawDetails = overrides.dataset.details;
    mode = "store";
    editorProofs = overrides.dataset.editorProofs ?? {};
    capturedAt = overrides.dataset.capturedAt ?? overrides.updatedAt;
    upstreamTotal = null;
    notice = "Catalog imported through the Persona Template admin area.";
  } else if (configuredMode === "live") {
    try {
      const live = await fetchLiveCatalog();
      rawTemplates = live.items;
      rawDetails = {};
      mode = "live";
      capturedAt = new Date().toISOString();
      upstreamTotal = live.total;
    } catch (error) {
      if (isDynamicUsageError(error)) throw error;
      degraded = true;
      notice = `Sumber live nggak bisa dihubungi (${sanitizeMessage(error)}). Untuk sekarang yang disajikan snapshot bawaan.`;
    }
  }

  // ---- assemble raw records: catalog first, then detail merges/relations ----
  const rawById = new Map<string, RawRecord>();
  const orderedIds: string[] = [];
  const catalogIds = new Set<string>();

  const register = (record: RawRecord, isCatalog: boolean) => {
    const id = readId(record.id);
    if (!id) return;
    const existing = rawById.get(id);
    if (existing) {
      rawById.set(id, { ...existing, ...record });
      return;
    }
    rawById.set(id, record);
    orderedIds.push(id);
    if (isCatalog) catalogIds.add(id);
  };

  for (const record of rawTemplates) register(record, true);

  for (const [key, detail] of Object.entries(rawDetails)) {
    if (!detail || typeof detail !== "object") continue;
    const id = readId(detail.id) ?? key;
    const base = rawById.get(id);
    const merged = base ? mergeRecords(base, { ...detail, id }) : { ...detail, id, __detail: true };
    if (!base) {
      rawById.set(id, merged);
      orderedIds.push(id);
    } else {
      rawById.set(id, merged);
    }
    for (const related of readArray(detail.related)) {
      if (related && typeof related === "object") register(related as RawRecord, false);
    }
  }

  const featuredIds = overrides.featuredIds ?? editorial.featuredIds;
  const featuredSet = new Set(featuredIds.map(String));
  const hiddenSet = new Set(overrides.hiddenIds.map(String));

  const templates: Template[] = [];
  orderedIds.forEach((id, order) => {
    const raw = rawById.get(id);
    if (!raw) return;
    const normalized = normalizeTemplate(raw, {
      upstream: SITE.upstream,
      order,
      relationOnly: !catalogIds.has(id),
    });
    if (!normalized) return;
    normalized.featured = featuredSet.has(id);
    normalized.hidden = hiddenSet.has(id);
    templates.push({ ...normalized });
  });

  const byId = new Map(templates.map((template) => [template.id, template]));
  const visible = templates.filter((template) => !template.hidden);

  const meta = {
    mode,
    configuredMode,
    upstream: SITE.upstream,
    capturedAt,
    recordCount: visible.length,
    detailCount: Object.keys(rawDetails).length,
    bundledCount: bundledTemplates.length,
    upstreamTotal,
    hiddenCount: hiddenSet.size,
    featuredCount: visible.filter((template) => template.featured).length,
    degraded,
    notice,
  };

  return { templates: visible, byId, meta, overrides, editorProofs };
}

async function dataset(): Promise<Dataset> {
  if (moduleCache && Date.now() - moduleCache.at < cacheTtl()) {
    return moduleCache.value;
  }
  const value = await buildDataset();
  moduleCache = { value, at: Date.now() - (value.meta.degraded ? cacheTtl() - DEGRADED_TTL_MS : 0) };
  return value;
}

export const getDataset = cache(dataset);

export function invalidateDataset(): void {
  moduleCache = null;
}

export async function getCatalog(): Promise<Template[]> {
  const data = await getDataset();
  return data.templates;
}

/**
 * Fill creator / song / relation data for the rows a page is about to render.
 *
 * Only the detail endpoint publishes those fields, and only ~24 rows are enriched per
 * render. In snapshot or store mode — or when a row already has them — this is a
 * no-op, so the bundled catalogue never gains data it cannot back up.
 */
export async function withDetails(templates: Template[]): Promise<Template[]> {
  if (templates.length === 0) return templates;
  const data = await getDataset();
  if (data.meta.mode !== "live") return templates;

  // Rows whose detail we already hold are merged here, so the selection below spends
  // its limited reads on records that have none yet.
  const hydrated = templates.map((template) => {
    if (template.detailSynced) return template;
    const known = detailPayloads.peek(template.id);
    return known ? applyDetail(template, known, SITE.upstream) : template;
  });

  return enrichTemplates(hydrated, {
    upstream: SITE.upstream,
    limit: ENRICH_LIMIT,
    // A card without a creator still renders, so a slow detail read is not worth
    // holding the page for; it simply stays blank and is retried next render.
    load: async (id) => {
      const known = detailPayloads.peek(id);
      if (known) return known;
      const detail = await fetchLiveDetail(id, { timeoutMs: 2500 });
      if (detail) detailPayloads.set(id, detail);
      return detail;
    },
  });
}

export async function getTemplateById(id: string): Promise<Template | null> {
  const data = await getDataset();
  const template = data.byId.get(id);
  if (!template || template.hidden) return null;

  if (data.meta.mode === "live" && !template.detailSynced) {
    const cached = detailPayloads.peek(id);
    const detail = cached ?? (await fetchLiveDetail(id));
    if (detail && !cached) detailPayloads.set(id, detail);
    if (detail) {
      const enriched = normalizeTemplate(detail, {
        upstream: SITE.upstream,
        order: template.order,
      });
      if (enriched) {
        return {
          ...enriched,
          featured: template.featured,
          hidden: false,
          relationOnly: false,
          detailSynced: true,
        };
      }
    }
  }

  return template;
}

export async function getFeaturedTemplates(): Promise<Template[]> {
  const data = await getDataset();
  // Curated order matters: follow the editorial/admin sequence first, then any
  // remaining flagged records in catalog order.
  const sequence = data.overrides.featuredIds ?? editorial.featuredIds;
  const ordered: Template[] = [];
  const seen = new Set<string>();

  for (const id of sequence) {
    const template = data.byId.get(String(id));
    if (!template || template.hidden || !template.featured) continue;
    if (seen.has(template.id)) continue;
    seen.add(template.id);
    ordered.push(template);
  }

  for (const template of data.templates) {
    if (!template.featured || seen.has(template.id)) continue;
    seen.add(template.id);
    ordered.push(template);
  }

  return ordered;
}

export async function getRelatedTemplates(
  template: Template,
  limit = 4,
): Promise<Template[]> {
  const data = await getDataset();
  const seen = new Set<string>([template.id]);
  const related: Template[] = [];

  for (const id of template.relatedIds) {
    if (seen.has(id)) continue;
    const candidate = data.byId.get(id);
    if (!candidate || candidate.hidden) continue;
    seen.add(id);
    related.push(candidate);
    if (related.length >= limit) return related;
  }

  // Fall back to records that share the app and aspect ratio. (Never invented:
  // these are directly comparable published records.)
  const fallback = data.templates
    .filter(
      (candidate) =>
        !seen.has(candidate.id) &&
        candidate.app === template.app &&
        candidate.ratio === template.ratio,
    )
    .slice(0, limit - related.length)
    .map((candidate) => {
      seen.add(candidate.id);
      return candidate;
    });

  return [...related, ...fallback];
}

export interface CatalogStats {
  total: number;
  capcut: number;
  alightMotion: number;
  other: number;
  withPreview: number;
  withCreator: number;
  withSongs: number;
  withVariants: number;
  detailSynced: number;
  avgDuration: number | null;
  ratios: { value: string; count: number }[];
  slots: { value: string; count: number }[];
  durations: { value: string; count: number }[];
  featured: number;
  hidden: number;
}

export async function getCatalogStats(): Promise<CatalogStats> {
  const data = await getDataset();
  const all = data.templates;
  const durations = all.map((t) => t.durationS).filter((value): value is number => value !== null);

  const tally = (values: string[]) => {
    const map = new Map<string, number>();
    for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  };

  return {
    total: all.length,
    capcut: all.filter((t) => t.app === "capcut").length,
    alightMotion: all.filter((t) => t.app === "alight-motion").length,
    other: all.filter((t) => t.app === "other").length,
    withPreview: all.filter((t) => t.previewUrl !== null).length,
    withCreator: all.filter((t) => t.creatorHandle !== null || t.creatorName !== null).length,
    withSongs: all.filter((t) => t.songs.length > 0).length,
    withVariants: all.filter((t) => t.variants.length > 0).length,
    detailSynced: all.filter((t) => t.detailSynced).length,
    avgDuration:
      durations.length > 0
        ? durations.reduce((sum, value) => sum + value, 0) / durations.length
        : null,
    ratios: tally(all.map((t) => t.ratio).filter((value): value is string => Boolean(value))),
    slots: tally(all.map((t) => (t.slots === null ? "unknown" : String(t.slots)))),
    durations: tally(
      all.map((t) => {
        if (t.durationS === null) return "unknown";
        if (t.durationS < 15) return "di bawah 15 dtk";
        if (t.durationS < 30) return "15–30 dtk";
        if (t.durationS < 60) return "30–60 dtk";
        return "60 dtk+";
      }),
    ),
    featured: all.filter((t) => t.featured).length,
    hidden: data.overrides.hiddenIds.length,
  };
}

export async function getEditorialConfig() {
  return editorial;
}

export { configuredMode };

/** Admin view: every record, including ones hidden from the public catalog. */
export async function getAdminCatalog(): Promise<Template[]> {
  const data = await getDataset();
  return Array.from(data.byId.values()).sort((a, b) => a.order - b.order);
}
