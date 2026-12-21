/** Shared data model for the Persona Template catalog. */

export type AppId = "capcut" | "alight-motion";
export type TemplateApp = AppId | "other";

/** Raw upstream / scraper records are untyped JSON. */
export type RawRecord = Record<string, unknown>;

export interface TemplateVariant {
  id: string;
  title: string;
  ratio: string | null;
}

export interface Template {
  id: string;
  title: string;
  /** False when the upstream record had no usable title. */
  hasTitle: boolean;
  app: TemplateApp;
  appLabel: string;
  ratio: string | null;
  width: number | null;
  height: number | null;
  durationS: number | null;
  slots: number | null;
  tier: string | null;
  ai: boolean;
  hasPreview: boolean;
  packageId: string | null;
  variants: TemplateVariant[];
  creatorHandle: string | null;
  creatorName: string | null;
  songs: string[];
  relatedIds: string[];
  pageUrl: string;
  coverUrl: string;
  previewUrl: string | null;
  /** True when a detail record from GET /api/t/{id} was merged in. */
  detailSynced: boolean;
  /**
   * True when the record was discovered through a detail payload's `related`
   * list rather than the catalog listing itself.
   */
  relationOnly: boolean;
  featured: boolean;
  hidden: boolean;
  /** Position in the source listing, used for the default "source order" sort. */
  order: number;
}

export interface RawDataset {
  templates: RawRecord[];
  details: Record<string, RawRecord>;
  capturedAt: string | null;
  /**
   * Per-slot timing uploaded with the dataset (the scrape's `editor` block). Optional
   * because older imports and the bundled snapshot do not carry it.
   */
  editorProofs?: Record<string, unknown> | null;
}

export interface Overrides {
  version: 1;
  updatedAt: string | null;
  /** null means "use the editorial defaults bundled in data/editorial.json". */
  featuredIds: string[] | null;
  hiddenIds: string[];
  dataset: RawDataset | null;
}

export type DataMode = "snapshot" | "live" | "store";

export interface DatasetMeta {
  mode: DataMode;
  configuredMode: "snapshot" | "live";
  upstream: string;
  capturedAt: string | null;
  recordCount: number;
  detailCount: number;
  bundledCount: number;
  upstreamTotal: number | null;
  hiddenCount: number;
  featuredCount: number;
  degraded: boolean;
  notice: string | null;
}

export interface Dataset {
  templates: Template[];
  byId: Map<string, Template>;
  meta: DatasetMeta;
  overrides: Overrides;
  /** Proofs that came with an admin import; empty unless the operator sent them. */
  editorProofs: Record<string, unknown>;
}

export interface Facet {
  value: string;
  label: string;
  count: number;
}

export type SortKey = "source" | "title" | "duration-asc" | "duration-desc" | "slots-desc";

export interface CatalogQuery {
  q?: string;
  app?: string;
  ratio?: string;
  duration?: string;
  slots?: string;
  sort?: SortKey;
  page?: number;
  limit?: number;
  featuredOnly?: boolean;
}

export interface NormalizedQuery {
  q: string;
  app: string;
  ratio: string;
  duration: string;
  slots: string;
  sort: SortKey;
  page: number;
  limit: number;
  featuredOnly: boolean;
}

export interface CatalogResult {
  items: Template[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  hasMore: boolean;
  facets: {
    apps: Facet[];
    ratios: Facet[];
    durations: Facet[];
    slots: Facet[];
  };
  query: NormalizedQuery;
}
