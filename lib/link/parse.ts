/**
 * "Build from a link" — pure parsing layer.
 *
 * The visitor pastes a CapCut / Alight Motion / TikTok / YouTube link, we read
 * whatever the public page exposes (Open Graph tags, JSON-LD, oEmbed) and turn
 * it into a *draft* record for the workbench. Nothing here invents data: any
 * field the source does not publish stays null and is reported as a note.
 *
 * Pure functions only — the network fetch lives in app/api/link/route.ts and the
 * behaviour below is asserted in scripts/check-link.mjs.
 */

export type SourceKind = "capcut" | "alight-motion" | "tiktok" | "youtube" | "other";
export type TemplateAppId = "capcut" | "alight-motion" | "other";

export interface LinkDraft {
  title: string | null;
  app: TemplateAppId;
  appLabel: string;
  ratio: string | null;
  width: number | null;
  height: number | null;
  durationS: number | null;
  /** Never guessed: only filled when the source states it. */
  slots: number | null;
  coverUrl: string | null;
  previewUrl: string | null;
  sourceUrl: string;
  sourceHost: string;
  sourceKind: SourceKind;
  creatorHandle: string | null;
  creatorName: string | null;
  /** A template link found inside a caption/description, when there is one. */
  templateLink: string | null;
  notes: string[];
}

export interface SourceInfo {
  kind: SourceKind;
  host: string;
  id: string | null;
}

const DEFAULT_PORTS = new Set(["", "80", "443"]);

/* ------------------------------------------------------------------ guards */

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".");
  if (parts.length !== 4) return false;
  const numbers = parts.map((part) => Number(part));
  if (numbers.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) return false;
  const [a, b] = numbers as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "" ||
    host === "localhost" ||
    host === "localhost.localdomain" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  ) {
    return true;
  }
  if (host === "::" || host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
    return true;
  }
  if (host.includes(":")) return false;
  if (isPrivateIpv4(host)) return true;
  // A bare hostname with no dot ("intranet") never resolves publicly.
  if (!host.includes(".")) return true;
  return false;
}

export type RejectReason =
  | "empty"
  | "not_a_url"
  | "unsupported_protocol"
  | "has_credentials"
  | "odd_port"
  | "private_host";

/**
 * Refuse anything that could make the server fetch its own network: this is the
 * SSRF guard in front of the probe route.
 */
export function linkRejectReason(raw: string): RejectReason | null {
  const value = (raw ?? "").trim();
  if (value.length === 0) return "empty";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "not_a_url";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "unsupported_protocol";
  if (url.username || url.password) return "has_credentials";
  if (!DEFAULT_PORTS.has(url.port)) return "odd_port";
  if (isPrivateHostname(url.hostname)) return "private_host";
  return null;
}

export function rejectMessage(reason: RejectReason): string {
  switch (reason) {
    case "empty":
      return "Paste a link first.";
    case "not_a_url":
      return "That does not look like a full link — it should start with https://";
    case "unsupported_protocol":
      return "Only http(s) links can be read.";
    case "has_credentials":
      return "Links with a username or password inside are refused.";
    case "odd_port":
      return "Only standard ports (80/443) are allowed.";
    case "private_host":
      return "That host is on a private network, so it is refused.";
    default:
      return "That link cannot be read.";
  }
}

/* ---------------------------------------------------------------- detection */

export function detectSource(raw: string): SourceInfo {
  let url: URL;
  try {
    url = new URL((raw ?? "").trim());
  } catch {
    return { kind: "other", host: "", id: null };
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "capcut.com" || host === "capcut.cn" || host.endsWith(".capcut.com")) {
    const index = segments.findIndex((part) => part === "t" || part === "template-detail");
    return { kind: "capcut", host, id: index >= 0 ? segments[index + 1] ?? null : null };
  }
  if (
    host === "alightmotion.com" ||
    host === "alightcreative.com" ||
    host.endsWith(".alightmotion.com") ||
    host.endsWith(".alightcreative.com")
  ) {
    return { kind: "alight-motion", host, id: segments.at(-1) ?? null };
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    const index = segments.indexOf("video");
    return { kind: "tiktok", host, id: index >= 0 ? segments[index + 1] ?? null : null };
  }
  if (host === "youtu.be") return { kind: "youtube", host, id: segments[0] ?? null };
  if (host === "youtube.com" || host.endsWith(".youtube.com")) {
    const short = segments[0];
    if (short === "shorts" || short === "embed" || short === "live") {
      return { kind: "youtube", host, id: segments[1] ?? null };
    }
    return { kind: "youtube", host, id: url.searchParams.get("v") };
  }
  return { kind: "other", host, id: null };
}

export function appLabelFor(app: TemplateAppId): string {
  if (app === "capcut") return "CapCut";
  if (app === "alight-motion") return "Alight Motion";
  return "Template";
}

/** oEmbed endpoint for platforms that publish one, else null. */
export function oembedUrlFor(raw: string, kind: SourceKind): string | null {
  const value = (raw ?? "").trim();
  if (linkRejectReason(value)) return null;
  if (kind === "tiktok") return `https://www.tiktok.com/oembed?url=${encodeURIComponent(value)}`;
  if (kind === "youtube") {
    return `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(value)}`;
  }
  return null;
}

/* ------------------------------------------------------------------ helpers */

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(tag)) !== null) {
    const name = (match[1] ?? "").toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (name && !(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return attrs;
}

/** All `<meta>` key → content pairs, first occurrence wins. */
export function parseMeta(html: string): Record<string, string> {
  const map: Record<string, string> = {};
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const attrs = parseAttrs(tag);
    const key = (attrs.property ?? attrs.name ?? "").toLowerCase();
    const content = attrs.content;
    if (key && content && !(key in map)) map[key] = content;
  }
  return map;
}

export function parseTitleTag(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return null;
  const text = decodeEntities((match[1] ?? "").replace(/\s+/g, " ").trim());
  return text.length > 0 ? text : null;
}

export function parseJsonLd(html: string): Record<string, unknown>[] {
  const blocks: Record<string, unknown>[] = [];
  const pattern = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    const raw = (match[1] ?? "").trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        if (item && typeof item === "object") blocks.push(item as Record<string, unknown>);
      }
    } catch {
      // Malformed JSON-LD is common; ignore it and keep the OG tags.
    }
  }
  return blocks;
}

/** ISO-8601 duration ("PT1M5S") or plain seconds → seconds. */
export function durationFromIso(value: string | null | undefined): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (/^\d+(\.\d+)?$/.test(text)) {
    const plain = Number(text);
    return plain > 0 && plain < 24 * 3600 ? plain : null;
  }
  const match = text.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (!match) return null;
  const [, days, hours, minutes, seconds] = match;
  if (!days && !hours && !minutes && !seconds) return null;
  const total =
    Number(days ?? 0) * 86400 +
    Number(hours ?? 0) * 3600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0);
  return total > 0 && total < 24 * 3600 ? Math.round(total * 10) / 10 : null;
}

const COMMON_RATIOS: Array<[number, number, string]> = [
  [9, 16, "9:16"],
  [16, 9, "16:9"],
  [4, 5, "4:5"],
  [5, 4, "5:4"],
  [1, 1, "1:1"],
  [3, 4, "3:4"],
  [4, 3, "4:3"],
  [2, 3, "2:3"],
  [3, 2, "3:2"],
  [21, 9, "21:9"],
  [9, 21, "9:21"],
];

/**
 * Nearest published aspect ratio, or null when the source dimensions are an odd
 * shape (a cropped phone screen, say) — better to say nothing than to lie.
 */
export function ratioFromSize(width: number | null, height: number | null): string | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const target = width / height;
  let best: string | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const [a, b, label] of COMMON_RATIOS) {
    const delta = Math.abs(a / b - target) / target;
    if (delta < bestDelta) {
      bestDelta = delta;
      best = label;
    }
  }
  return bestDelta <= 0.03 ? best : null;
}

export function extractTemplateLink(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.match(
    /https?:\/\/(?:www\.)?(?:capcut\.com|alightmotion\.com|alightcreative\.com)\/[^\s"'<>()]+/i,
  );
  if (!match) return null;
  return match[0].replace(/[.,;:]+$/, "");
}

/** Trailing segments that are just the site's own branding. */
const BRAND_SEGMENTS = new Set([
  "capcut",
  "capcut template",
  "capcut templates",
  "alight motion",
  "alight motion preset",
  "alight motion presets",
  "preset alight motion",
  "am preset",
  "tiktok",
  "youtube",
  "template viral",
  "templateviral",
  "persona template",
]);

function isBrandSegment(segment: string): boolean {
  const normalised = segment.toLowerCase().replace(/\s+/g, " ").trim();
  return BRAND_SEGMENTS.has(normalised);
}

function cleanTitle(raw: string | null, host: string): string | null {
  if (!raw) return null;
  let title = raw.replace(/\s+/g, " ").trim();

  const suffixes = [/ on TikTok$/i, / - YouTube$/i];
  for (const suffix of suffixes) title = title.replace(suffix, "");

  if (host) {
    const generic = new RegExp(
      `\\s*[|\\-–]\\s*${host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*$`,
      "i",
    );
    title = title.replace(generic, "");
  }

  // Peel trailing brand-only segments: "Title | Alight Motion Preset | Template Viral".
  for (let guard = 0; guard < 4; guard += 1) {
    const match = title.match(/\s*[|·•–—\-]\s*([^|·•–—\-]+)$/);
    if (!match) break;
    if (!isBrandSegment(match[1] ?? "")) break;
    const next = title.slice(0, match.index).trim();
    if (next.length === 0) break;
    title = next;
  }

  title = title.trim();
  return title.length > 0 ? title : null;
}

/**
 * Which app a record belongs to, from the host and — when the source is not a
 * template container — from the words the page itself published.
 */
export function inferApp(
  kind: SourceKind,
  title: string | null,
  description: string | null,
): TemplateAppId {
  if (kind === "capcut") return "capcut";
  if (kind === "alight-motion") return "alight-motion";
  const text = `${title ?? ""} ${description ?? ""}`.toLowerCase();
  if (/alight\s*motion|preset\s*alight|am\s*preset/.test(text)) return "alight-motion";
  if (/capcut|template\s*capcut/.test(text)) return "capcut";
  return "other";
}

function positiveNumber(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.round(number);
}

function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim().length > 0) return value.trim();
  }
  return null;
}


/* ------------------------------------------------------------------- drafts */

export function draftFromHtml(rawUrl: string, html: string): LinkDraft {
  const source = detectSource(rawUrl);
  const meta = parseMeta(html);
  const jsonLd = parseJsonLd(html);

  const title =
    cleanTitle(firstString(meta["og:title"], meta["twitter:title"]), source.host) ??
    cleanTitle(parseTitleTag(html), source.host);

  const coverUrl = firstString(
    meta["og:image:secure_url"],
    meta["og:image"],
    meta["twitter:image"],
  );
  const previewUrl = firstString(
    meta["og:video:secure_url"],
    meta["og:video:url"],
    meta["og:video"],
    meta["twitter:player:stream"],
  );

  const videoObject = jsonLd.find((block) => {
    const type = block["@type"];
    return type === "VideoObject" || (Array.isArray(type) && type.includes("VideoObject"));
  });

  const width =
    positiveNumber(meta["og:video:width"]) ?? positiveNumber(videoObject?.["width"]) ?? null;
  const height =
    positiveNumber(meta["og:video:height"]) ?? positiveNumber(videoObject?.["height"]) ?? null;
  const durationS =
    durationFromIso(firstString(meta["og:video:duration"], meta["video:duration"])) ??
    durationFromIso(firstString(videoObject?.["duration"])) ??
    null;

  const rawTitle = firstString(meta["og:title"], meta["twitter:title"]) ?? parseTitleTag(html);
  const description = firstString(meta["og:description"], meta["description"]);
  const app = inferApp(source.kind, rawTitle, description);
  const notes: string[] = [];

  if (source.kind !== "capcut" && source.kind !== "alight-motion" && app !== "other") {
    notes.push(`The app was inferred as ${appLabelFor(app)} from the page text, not from the link.`);
  }

  if (source.kind === "tiktok" || source.kind === "youtube") {
    notes.push(
      "The video page is not a template container, so this draft uses it as the source of truth for the title and cover only.",
    );
  }
  if (!title) notes.push("The page did not publish a title.");
  if (!coverUrl) notes.push("No cover image was published.");
  if (!previewUrl) notes.push("No MP4 preview was published.");
  if (!durationS) notes.push("Runtime is not published — set it below.");
  if (!width || !height) notes.push("Video dimensions are not published.");
  notes.push("Photo slot count is not published by any of these sources — set it below.");

  const templateLink = extractTemplateLink(description) ?? extractTemplateLink(title);

  return {
    title,
    app,
    appLabel: appLabelFor(app),
    ratio: ratioFromSize(width, height),
    width,
    height,
    durationS,
    slots: null,
    coverUrl,
    previewUrl,
    sourceUrl: rawUrl.trim(),
    sourceHost: source.host,
    sourceKind: source.kind,
    creatorHandle: null,
    creatorName: null,
    templateLink,
    notes,
  };
}

export function draftFromOEmbed(rawUrl: string, payload: unknown): LinkDraft {
  const source = detectSource(rawUrl);
  const data = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;

  const title = cleanTitle(firstString(data["title"]), source.host);
  const coverUrl = firstString(data["thumbnail_url"]);
  const authorName = firstString(data["author_name"]);
  const authorUrl = firstString(data["author_url"]);
  const handleMatch = authorUrl?.match(/@([\w.]+)/);
  const app = inferApp(source.kind, title, null);

  const notes: string[] = [
    "Read through the platform's public oEmbed endpoint — title, author and cover only.",
  ];
  if (!title) notes.push("The platform returned no title.");
  notes.push("Runtime, dimensions and photo slot count are not published — set them below.");

  return {
    title,
    app,
    appLabel: appLabelFor(app),
    ratio: null,
    width: null,
    height: null,
    durationS: null,
    slots: null,
    coverUrl,
    previewUrl: null,
    sourceUrl: rawUrl.trim(),
    sourceHost: source.host,
    sourceKind: source.kind,
    creatorHandle: handleMatch?.[1] ?? authorName,
    creatorName: authorName,
    templateLink: extractTemplateLink(title),
    notes,
  };
}

/** Stable id for a draft, so the workbench and poster stay deterministic. */
export function draftIdFor(draft: LinkDraft): string {
  const bits = `${draft.sourceHost}/${draft.title ?? draft.sourceUrl}`;
  let hash = 2166136261;
  for (let index = 0; index < bits.length; index += 1) {
    hash ^= bits.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `link-${Math.abs(hash).toString(36).slice(0, 6)}`;
}
