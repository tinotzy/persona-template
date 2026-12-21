import "server-only";

import editorialJson from "@/data/editorial.json";
import editorJson from "@/data/source/editor.json";
import detailsJson from "@/data/source/details.json";
import metaJson from "@/data/source/meta.json";
import templatesJson from "@/data/source/templates.json";
import type { RawRecord } from "@/lib/data/types";

/**
 * Bundled snapshot of the upstream template index.
 *
 * The files in /data/source are verbatim output of the public API — the same
 * shape scrape.py writes — so refreshing the catalog never requires touching
 * component code. See scripts/fetch-catalog.mjs and scripts/import-scrape.mjs.
 */

export interface SnapshotMeta {
  upstream: string;
  capturedAt: string | null;
  capturedFrom: string[];
  counts: {
    capcut: number;
    "alight-motion": number;
    total: number;
    details: number;
  };
  upstreamTotals: {
    all: number | null;
    capcut: number | null;
    "alight-motion": number | null;
  };
  notes: string[];
}

export interface EditorialConfig {
  updatedAt: string;
  note: string;
  heroTemplateId: string | null;
  featuredIds: string[];
  spotlightNote: string;
}

export const bundledTemplates = templatesJson as RawRecord[];
export const bundledDetails = detailsJson as Record<string, RawRecord>;
export const snapshotMeta = metaJson as SnapshotMeta;

/**
 * What our own scrape could prove about each project's slot timing, keyed by
 * template id. Written by `scripts/import-templary.mjs`; an empty object means
 * the bundled snapshot predates the proof step, and the workbench then falls
 * back to tiling the runtime evenly.
 */
export const bundledEditorProofs = editorJson as Record<string, unknown>;

export function snapshotProofCount(): number {
  return Object.keys(bundledEditorProofs).length;
}

export const editorial: EditorialConfig = {
  updatedAt: editorialJson.updatedAt,
  note: editorialJson.note,
  heroTemplateId: editorialJson.heroTemplateId ?? null,
  featuredIds: editorialJson.featuredIds ?? [],
  spotlightNote: editorialJson.spotlightNote ?? "",
};

export function snapshotCounts(): { total: number; details: number } {
  return {
    total: bundledTemplates.length,
    details: Object.keys(bundledDetails).length,
  };
}
