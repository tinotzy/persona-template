import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { getCatalog, invalidateDataset } from "@/lib/data/dataset";
import { StoreUnavailableError, patchOverrides, readOverrides } from "@/lib/data/overrides";

export const dynamic = "force-dynamic";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

function sanitizeIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const ids = value
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter((entry) => ID_PATTERN.test(entry));
  return Array.from(new Set(ids)).slice(0, 500);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_body", message: "Expected a JSON body." },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "invalid_body", message: "Expected a JSON object." },
      { status: 400 },
    );
  }

  const payload = body as Record<string, unknown>;
  const catalog = await getCatalog();
  const knownIds = new Set(catalog.map((template) => template.id));

  const current = await readOverrides();
  let featuredIds = current.featuredIds ?? catalog.filter((t) => t.featured).map((t) => t.id);
  let hiddenIds = [...current.hiddenIds];

  if (Array.isArray(payload.featuredIds)) {
    const sanitized = sanitizeIds(payload.featuredIds);
    if (!sanitized) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    const unknown = sanitized.filter((id) => !knownIds.has(id));
    if (unknown.length > 0) {
      return NextResponse.json(
        {
          error: "unknown_ids",
          message: `These ids are not in the catalog: ${unknown.slice(0, 8).join(", ")}`,
        },
        { status: 422 },
      );
    }
    featuredIds = sanitized;
  } else if (payload.featuredIds === null) {
    featuredIds = catalog.filter((t) => t.featured).map((t) => t.id);
  }

  if (Array.isArray(payload.hiddenIds)) {
    const sanitized = sanitizeIds(payload.hiddenIds);
    if (!sanitized) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    const unknown = sanitized.filter((id) => !knownIds.has(id));
    if (unknown.length > 0) {
      return NextResponse.json(
        {
          error: "unknown_ids",
          message: `These ids are not in the catalog: ${unknown.slice(0, 8).join(", ")}`,
        },
        { status: 422 },
      );
    }
    hiddenIds = sanitized;
  }

  if (typeof payload.toggleFeatured === "string") {
    const id = payload.toggleFeatured.trim();
    if (!knownIds.has(id)) {
      return NextResponse.json({ error: "unknown_id" }, { status: 422 });
    }
    featuredIds = featuredIds.includes(id)
      ? featuredIds.filter((entry) => entry !== id)
      : [...featuredIds, id];
  }

  if (typeof payload.toggleHidden === "string") {
    const id = payload.toggleHidden.trim();
    if (!knownIds.has(id)) {
      return NextResponse.json({ error: "unknown_id" }, { status: 422 });
    }
    hiddenIds = hiddenIds.includes(id)
      ? hiddenIds.filter((entry) => entry !== id)
      : [...hiddenIds, id];
  }

  try {
    const next = await patchOverrides({ featuredIds, hiddenIds });
    invalidateDataset();
    revalidatePath("/", "layout");
    return NextResponse.json({
      ok: true,
      overrides: {
        featuredIds: next.featuredIds,
        hiddenIds: next.hiddenIds,
        updatedAt: next.updatedAt,
      },
    });
  } catch (error) {
    if (error instanceof StoreUnavailableError) {
      return NextResponse.json(
        { error: "store_unavailable", message: error.message },
        { status: 503 },
      );
    }
    console.error("[api/admin/overrides] failed", error);
    return NextResponse.json(
      { error: "write_failed", message: "The change could not be saved." },
      { status: 500 },
    );
  }
}
