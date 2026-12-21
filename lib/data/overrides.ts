import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

import { sanitizeProofEntries } from "@/lib/data/editor-proofs";
import type { Overrides, RawDataset, RawRecord } from "@/lib/data/types";

/**
 * Persistence for admin edits.
 *
 * Serverless functions cannot rely on a writable filesystem, so three adapters
 * are supported:
 *   blob     — Vercel Blob (BLOB_READ_WRITE_TOKEN), the production path
 *   file     — ./.data/overrides.json, for local development only
 *   readonly — no store configured; the admin area reports this honestly
 */

export type StoreKind = "blob" | "file" | "readonly";

export class StoreUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoreUnavailableError";
  }
}

const FILE_DIR = path.join(process.cwd(), ".data");
const FILE_PATH = path.join(FILE_DIR, "overrides.json");
const BLOB_PATHNAME = "persona/overrides.json";

export function emptyOverrides(): Overrides {
  return {
    version: 1,
    updatedAt: null,
    featuredIds: null,
    hiddenIds: [],
    dataset: null,
  };
}

export function storeKind(): StoreKind {
  if (process.env.BLOB_READ_WRITE_TOKEN) return "blob";
  if (process.env.VERCEL) return "readonly";
  return "file";
}

export function storeDescription(): { kind: StoreKind; detail: string; writable: boolean } {
  const kind = storeKind();
  if (kind === "blob") {
    return {
      kind,
      detail: "Vercel Blob store detected. Featured picks, visibility and imports persist across deployments.",
      writable: true,
    };
  }
  if (kind === "file") {
    return {
      kind,
      detail: "Local file store at ./.data/overrides.json. Development only — serverless filesystems are ephemeral.",
      writable: true,
    };
  }
  return {
    kind,
    detail:
      "No writable store on this deployment. Set BLOB_READ_WRITE_TOKEN to persist admin changes; the catalog itself is still served from the bundled snapshot or live source.",
    writable: false,
  };
}

function parseDataset(value: unknown): RawDataset | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const templates = Array.isArray(record.templates)
    ? (record.templates.filter((entry) => entry && typeof entry === "object") as RawRecord[])
    : [];
  if (templates.length === 0) return null;

  const detailsSource = record.details;
  const details: Record<string, RawRecord> = {};
  if (detailsSource && typeof detailsSource === "object" && !Array.isArray(detailsSource)) {
    for (const [key, entry] of Object.entries(detailsSource as Record<string, unknown>)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      if (entry && typeof entry === "object") details[key] = entry as RawRecord;
    }
  }

  return {
    templates,
    details,
    capturedAt: typeof record.capturedAt === "string" ? record.capturedAt : null,
    // Sanitised on the way in as well: a store file is editable by hand.
    editorProofs: sanitizeProofEntries(record.editorProofs).proofs,
  };
}

export function parseOverrides(value: unknown): Overrides {
  const base = emptyOverrides();
  if (!value || typeof value !== "object") return base;
  const record = value as Record<string, unknown>;

  const featured = Array.isArray(record.featuredIds)
    ? record.featuredIds.map((id) => String(id)).filter(Boolean)
    : null;
  const hidden = Array.isArray(record.hiddenIds)
    ? record.hiddenIds.map((id) => String(id)).filter(Boolean)
    : [];

  return {
    version: 1,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : null,
    featuredIds: featured,
    hiddenIds: Array.from(new Set(hidden)),
    dataset: parseDataset(record.dataset),
  };
}

async function readFromBlob(): Promise<Overrides | null> {
  const { list } = await import("@vercel/blob");
  const { blobs } = await list({ prefix: BLOB_PATHNAME, limit: 10 });
  const target = blobs.find((blob) => blob.pathname === BLOB_PATHNAME) ?? blobs[0];
  if (!target) return null;
  const response = await fetch(target.url, { cache: "no-store" });
  if (!response.ok) return null;
  return parseOverrides(await response.json());
}

async function writeToBlob(value: Overrides): Promise<void> {
  const { put } = await import("@vercel/blob");
  await put(BLOB_PATHNAME, JSON.stringify(value), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
}

export async function readOverrides(): Promise<Overrides> {
  const kind = storeKind();
  try {
    if (kind === "blob") {
      const parsed = await readFromBlob();
      return parsed ?? emptyOverrides();
    }
    if (kind === "file") {
      const raw = await fs.readFile(FILE_PATH, "utf8");
      return parseOverrides(JSON.parse(raw));
    }
  } catch {
    // A missing or unreadable store is not an error: fall back to defaults.
    return emptyOverrides();
  }
  return emptyOverrides();
}

export async function writeOverrides(value: Overrides): Promise<Overrides> {
  const kind = storeKind();
  const next: Overrides = { ...value, version: 1, updatedAt: new Date().toISOString() };

  if (kind === "readonly") {
    throw new StoreUnavailableError(
      "This deployment has no writable store. Configure BLOB_READ_WRITE_TOKEN in the Vercel project to save admin changes.",
    );
  }

  if (kind === "blob") {
    await writeToBlob(next);
    return next;
  }

  await fs.mkdir(FILE_DIR, { recursive: true });
  await fs.writeFile(FILE_PATH, JSON.stringify(next, null, 1), "utf8");
  return next;
}

export async function resetOverrides(): Promise<Overrides> {
  return writeOverrides(emptyOverrides());
}

/** Merge a patch into the current overrides document. */
export async function patchOverrides(
  patch: Partial<Pick<Overrides, "featuredIds" | "hiddenIds" | "dataset">>,
): Promise<Overrides> {
  const current = await readOverrides();
  return writeOverrides({ ...current, ...patch });
}
