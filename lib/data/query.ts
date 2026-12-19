import { formatDuration } from "@/lib/format";
import type {
  CatalogQuery,
  CatalogResult,
  Facet,
  NormalizedQuery,
  SortKey,
  Template,
} from "@/lib/data/types";

export const DEFAULT_LIMIT = 24;
export const MAX_LIMIT = 60;

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "source", label: "Source order" },
  { value: "title", label: "Title A–Z" },
  { value: "duration-asc", label: "Duration: short first" },
  { value: "duration-desc", label: "Duration: long first" },
  { value: "slots-desc", label: "Most photo slots" },
];

interface Bucket {
  value: string;
  label: string;
  test: (template: Template) => boolean;
}

export const DURATION_BUCKETS: Bucket[] = [
  { value: "u15", label: "Under 15s", test: (t) => t.durationS !== null && t.durationS < 15 },
  {
    value: "15-30",
    label: "15 – 30s",
    test: (t) => t.durationS !== null && t.durationS >= 15 && t.durationS < 30,
  },
  {
    value: "30-60",
    label: "30 – 60s",
    test: (t) => t.durationS !== null && t.durationS >= 30 && t.durationS < 60,
  },
  { value: "60+", label: "60s and up", test: (t) => t.durationS !== null && t.durationS >= 60 },
];

export const SLOT_BUCKETS: Bucket[] = [
  { value: "1", label: "1 slot", test: (t) => t.slots === 1 },
  { value: "2-3", label: "2 – 3 slots", test: (t) => t.slots !== null && t.slots >= 2 && t.slots <= 3 },
  { value: "4-6", label: "4 – 6 slots", test: (t) => t.slots !== null && t.slots >= 4 && t.slots <= 6 },
  { value: "7+", label: "7+ slots", test: (t) => t.slots !== null && t.slots >= 7 },
];

const SORT_KEYS = new Set<string>(SORT_OPTIONS.map((option) => option.value));

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function normalizeQuery(input: CatalogQuery): NormalizedQuery {
  const sort = input.sort && SORT_KEYS.has(input.sort) ? input.sort : "source";
  const limit = clampNumber(Math.trunc(input.limit ?? DEFAULT_LIMIT) || DEFAULT_LIMIT, 1, MAX_LIMIT);
  const page = Math.max(1, Math.trunc(input.page ?? 1) || 1);

  return {
    q: (input.q ?? "").trim().slice(0, 120),
    app: input.app === "capcut" || input.app === "alight-motion" ? input.app : "all",
    ratio: (input.ratio ?? "").trim() || "all",
    duration: DURATION_BUCKETS.some((b) => b.value === input.duration) ? (input.duration as string) : "all",
    slots: SLOT_BUCKETS.some((b) => b.value === input.slots) ? (input.slots as string) : "all",
    sort,
    page,
    limit,
    featuredOnly: Boolean(input.featuredOnly),
  };
}

function searchHaystack(template: Template): string {
  return [
    template.title,
    template.id,
    template.creatorHandle ?? "",
    template.creatorName ?? "",
    ...template.songs,
  ]
    .join(" ")
    .toLowerCase();
}

function matchesQuery(template: Template, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = searchHaystack(template);
  return tokens.every((token) => haystack.includes(token));
}

interface FilterOptions {
  ignore?: "app" | "ratio" | "duration" | "slots";
}

function passesFilters(template: Template, query: NormalizedQuery, options: FilterOptions = {}): boolean {
  if (query.featuredOnly && !template.featured) return false;
  if (query.app !== "all" && options.ignore !== "app" && template.app !== query.app) return false;
  if (query.ratio !== "all" && options.ignore !== "ratio" && template.ratio !== query.ratio) {
    return false;
  }
  if (query.duration !== "all" && options.ignore !== "duration") {
    const bucket = DURATION_BUCKETS.find((entry) => entry.value === query.duration);
    if (bucket && !bucket.test(template)) return false;
  }
  if (query.slots !== "all" && options.ignore !== "slots") {
    const bucket = SLOT_BUCKETS.find((entry) => entry.value === query.slots);
    if (bucket && !bucket.test(template)) return false;
  }
  return true;
}

function sortTemplates(items: Template[], sort: SortKey, tokens: string[]): Template[] {
  const sorted = [...items];

  const nullsLast = (a: number | null, b: number | null, direction: 1 | -1) => {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return direction * (a - b);
  };

  switch (sort) {
    case "title":
      sorted.sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));
      break;
    case "duration-asc":
      sorted.sort((a, b) => nullsLast(a.durationS, b.durationS, 1) || a.order - b.order);
      break;
    case "duration-desc":
      sorted.sort((a, b) => nullsLast(a.durationS, b.durationS, -1) || a.order - b.order);
      break;
    case "slots-desc":
      sorted.sort((a, b) => nullsLast(a.slots, b.slots, -1) || a.order - b.order);
      break;
    default:
      sorted.sort((a, b) => a.order - b.order);
  }

  if (tokens.length > 0 && sort === "source") {
    const score = (template: Template): number => {
      const title = template.title.toLowerCase();
      const joined = tokens.join(" ");
      if (template.id === joined) return 0;
      if (title === joined) return 1;
      if (title.startsWith(tokens[0] ?? "")) return 2;
      if (title.includes(joined)) return 3;
      return 4;
    };
    sorted.sort((a, b) => score(a) - score(b) || a.order - b.order);
  }

  return sorted;
}

function buildFacet(
  pool: Template[],
  values: { value: string; label: string; test?: (t: Template) => boolean }[],
): Facet[] {
  return values
    .map((entry) => ({
      value: entry.value,
      label: entry.label,
      count: pool.filter((template) => (entry.test ? entry.test(template) : true)).length,
    }))
    .filter((facet) => facet.count > 0 || facet.value === "all");
}

export function runQuery(templates: Template[], queryInput: CatalogQuery): CatalogResult {
  const query = normalizeQuery(queryInput);
  const tokens = query.q.toLowerCase().split(/\s+/).filter(Boolean);

  const searchPool = templates.filter((template) => matchesQuery(template, tokens));

  const matched = searchPool.filter((template) => passesFilters(template, query));
  const sorted = sortTemplates(matched, query.sort, tokens);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / query.limit));
  const page = clampNumber(query.page, 1, pageCount);
  const start = (page - 1) * query.limit;
  const items = sorted.slice(start, start + query.limit);

  const appPool = searchPool.filter((template) =>
    passesFilters(template, query, { ignore: "app" }),
  );
  const ratioPool = searchPool.filter((template) =>
    passesFilters(template, query, { ignore: "ratio" }),
  );
  const durationPool = searchPool.filter((template) =>
    passesFilters(template, query, { ignore: "duration" }),
  );
  const slotsPool = searchPool.filter((template) =>
    passesFilters(template, query, { ignore: "slots" }),
  );

  const distinctRatios = Array.from(
    new Set(templates.map((template) => template.ratio).filter((ratio): ratio is string => Boolean(ratio))),
  ).sort((a, b) => {
    const ratioValue = (value: string) => {
      const [w, h] = value.split(":").map(Number);
      return w && h ? w / h : 0;
    };
    return ratioValue(b) - ratioValue(a) || a.localeCompare(b);
  });

  const facets = {
    apps: [
      { value: "all", label: "All apps", count: appPool.length },
      { value: "capcut", label: "CapCut", count: appPool.filter((t) => t.app === "capcut").length },
      {
        value: "alight-motion",
        label: "Alight Motion",
        count: appPool.filter((t) => t.app === "alight-motion").length,
      },
    ],
    ratios: buildFacet(
      ratioPool,
      [{ value: "all", label: "All ratios" }, ...distinctRatios.map((ratio) => ({ value: ratio, label: ratio, test: (t: Template) => t.ratio === ratio }))],
    ),
    durations: buildFacet(durationPool, [
      { value: "all", label: "Any duration" },
      ...DURATION_BUCKETS.map((bucket) => ({
        value: bucket.value,
        label: bucket.label,
        test: bucket.test,
      })),
    ]),
    slots: buildFacet(slotsPool, [
      { value: "all", label: "Any slot count" },
      ...SLOT_BUCKETS.map((bucket) => ({
        value: bucket.value,
        label: bucket.label,
        test: bucket.test,
      })),
    ]),
  };

  return {
    items,
    total,
    page,
    limit: query.limit,
    pageCount,
    hasMore: page < pageCount,
    facets,
    query,
  };
}

/** Human-readable one-line description derived only from published fields. */
export function describeTemplate(template: Template): string {
  const parts: string[] = [];
  const slotCount = template.slots;
  const article = slotCount !== null && /^(8|11|18)/.test(String(slotCount)) ? "An" : "A";
  const slotText =
    slotCount === null
      ? article
      : slotCount === 1
        ? `${article} single-slot`
        : `${article} ${slotCount}-slot`;
  parts.push(
    `${slotText} ${template.appLabel} ${template.app === "capcut" ? "template" : template.app === "alight-motion" ? "preset" : "project"}`,
  );
  if (template.ratio) parts.push(`framed at ${template.ratio}`);
  if (template.width && template.height) parts.push(`(${template.width}×${template.height})`);
  const duration = formatDuration(template.durationS);
  if (duration) parts.push(`that runs ${duration}`);
  return `${parts.join(" ")}.`;
}

/** Deterministic random pick (used by the "surprise me" action). */
export function pickRandom(templates: Template[], count = 1): Template[] {
  const pool = [...templates];
  const picked: Template[] = [];
  for (let i = 0; i < count && pool.length > 0; i += 1) {
    const index = Math.floor(Math.random() * pool.length);
    const [item] = pool.splice(index, 1);
    if (item) picked.push(item);
  }
  return picked;
}
