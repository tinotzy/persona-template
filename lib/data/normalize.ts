import type {
  AppId,
  RawRecord,
  Template,
  TemplateApp,
  TemplateVariant,
} from "@/lib/data/types";

/**
 * Normalisation layer.
 *
 * The upstream API (and therefore scrape.py output) is loosely typed: any field
 * can be missing, null, a string or a number. Nothing here invents a value — a
 * field that the source does not publish stays null so the UI can say so.
 */

export function readString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function readNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function readBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1 || value === "1") return true;
  return false;
}

export function readArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    return value
      .split(/[,|]/)
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return [];
}

export function readId(value: unknown): string | null {
  const direct = readString(value);
  if (direct) return direct;
  if (value && typeof value === "object") {
    const nested = value as RawRecord;
    return readString(nested.id);
  }
  return null;
}

export function normalizeApp(value: unknown): TemplateApp {
  const raw = readString(value)?.toLowerCase() ?? "";
  if (raw === "capcut") return "capcut";
  if (raw === "alight-motion" || raw === "alight motion" || raw === "alightmotion") {
    return "alight-motion";
  }
  if (raw === "am") return "alight-motion";
  return "other";
}

export function appLabel(app: TemplateApp): string {
  if (app === "capcut") return "CapCut";
  if (app === "alight-motion") return "Alight Motion";
  return "Unclassified";
}

function normalizeVariants(value: unknown): TemplateVariant[] {
  return readArray(value)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const record = entry as RawRecord;
      const id = readId(record.id);
      if (!id) return null;
      const variant: TemplateVariant = {
        id,
        title: readString(record.title) ?? `Template #${id}`,
        ratio: readString(record.ratio),
      };
      return variant;
    })
    .filter((entry): entry is TemplateVariant => entry !== null);
}

function normalizeSongs(value: unknown): string[] {
  const seen = new Set<string>();
  const songs: string[] = [];
  for (const entry of readArray(value)) {
    let label: string | null = null;
    if (typeof entry === "string") {
      label = entry.trim() || null;
    } else if (entry && typeof entry === "object") {
      const record = entry as RawRecord;
      const title = readString(record.title);
      const artist = readString(record.artist) ?? readString(record.author);
      label = title ? (artist ? `${title} — ${artist}` : title) : artist;
    }
    if (label && !seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      songs.push(label);
    }
  }
  return songs;
}

function normalizeRelated(value: unknown): string[] {
  const ids: string[] = [];
  for (const entry of readArray(value)) {
    const id = readId(entry);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

export interface NormalizeContext {
  upstream: string;
  order?: number;
  relationOnly?: boolean;
}

export function coverUrlFor(upstream: string, id: string): string {
  return `${upstream}/api/t/${encodeURIComponent(id)}/cover.webp`;
}

export function previewUrlFor(upstream: string, id: string): string {
  return `${upstream}/api/t/${encodeURIComponent(id)}/preview.mp4`;
}

export function pageUrlFor(upstream: string, id: string): string {
  return `${upstream}/id/t/${encodeURIComponent(id)}`;
}

/** Turn one raw record (catalog row, detail payload or CSV row) into a Template. */
export function normalizeTemplate(record: RawRecord, context: NormalizeContext): Template | null {
  const id = readId(record.id);
  if (!id) return null;

  const app = normalizeApp(record.app);
  const rawTitle = readString(record.title);
  const creatorHandle =
    readString(record.tiktokUsername) ??
    readString(record.tiktok_username) ??
    readString(record.username);
  const creatorName = readString(record.author) ?? readString(record.author_name);
  const coverOverride = readString(record.cover_url);
  const previewOverride = readString(record.preview_url);
  const pageOverride = readString(record.page_url);
  const hasPreview = readBoolean(record.preview) || Boolean(previewOverride);

  return {
    id,
    title: rawTitle ?? `Template #${id}`,
    hasTitle: Boolean(rawTitle),
    app,
    appLabel: appLabel(app),
    ratio: readString(record.ratio),
    width: readNumber(record.width),
    height: readNumber(record.height),
    durationS: readNumber(record.duration_s ?? record.duration),
    slots: readNumber(record.slots),
    tier: readString(record.tier),
    ai: readBoolean(record.ai),
    hasPreview,
    packageId: readId(record.package_id),
    variants: normalizeVariants(record.projects),
    creatorHandle,
    creatorName,
    songs: normalizeSongs(record.songs),
    relatedIds: normalizeRelated(record.related ?? record.related_ids),
    pageUrl: pageOverride ?? pageUrlFor(context.upstream, id),
    coverUrl: coverOverride ?? coverUrlFor(context.upstream, id),
    previewUrl: hasPreview
      ? (previewOverride ?? previewUrlFor(context.upstream, id))
      : null,
    detailSynced:
      readBoolean(record.__detail) ||
      record.songs !== undefined ||
      record.related !== undefined ||
      creatorHandle !== null ||
      creatorName !== null,
    relationOnly: context.relationOnly ?? false,
    featured: false,
    hidden: false,
    order: context.order ?? 0,
  };
}

/** Merge a detail payload over a catalog record without losing catalog fields. */
export function mergeRecords(catalog: RawRecord, detail: RawRecord): RawRecord {
  const merged: RawRecord = { ...catalog };
  for (const [key, value] of Object.entries(detail)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "string" && value.trim() === "") continue;
    if (Array.isArray(value) && value.length === 0 && merged[key] !== undefined) continue;
    merged[key] = value;
  }
  merged.__detail = true;
  return merged;
}

export const APP_IDS: AppId[] = ["capcut", "alight-motion"];
