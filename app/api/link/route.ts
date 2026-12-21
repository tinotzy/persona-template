import { NextResponse } from "next/server";

import {
  detectSource,
  draftFromHtml,
  draftFromOEmbed,
  linkRejectReason,
  oembedUrlFor,
  rejectMessage,
  type LinkDraft,
} from "@/lib/link/parse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TIMEOUT_MS = 9000;
const MAX_BYTES = 900_000;
const UA =
  "Mozilla/5.0 (compatible; PersonaTemplateLinkProbe/1.0; +https://persona-template-beta.vercel.app/from-link)";

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return (await response.text()).slice(0, MAX_BYTES);

  const decoder = new TextDecoder("utf-8", { fatal: false });
  let text = "";
  let bytes = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      bytes += value.byteLength;
      text += decoder.decode(value, { stream: true });
      if (bytes >= MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        break;
      }
    }
  }
  return text + decoder.decode();
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

/**
 * GET /api/link?url=… — read a public template / video page and return a draft
 * record. The motion itself is not recoverable: only metadata, cover and (for
 * CapCut) a preview MP4 are public.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("url") ?? "";
  const cleaned = raw.trim();

  const rejected = linkRejectReason(cleaned);
  if (rejected) {
    return json({ ok: false, error: rejected, message: rejectMessage(rejected) }, 400);
  }

  const source = detectSource(cleaned);
  const notes: string[] = [];

  // Platforms with an oEmbed endpoint: cheapest and most reliable read.
  const oembedUrl = oembedUrlFor(cleaned, source.kind);
  if (oembedUrl) {
    try {
      const response = await fetch(oembedUrl, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { accept: "application/json", "user-agent": UA },
        cache: "no-store",
      });
      if (response.ok) {
        const payload: unknown = await response.json();
        const draft = draftFromOEmbed(cleaned, payload);
        return json({ ok: true, draft, via: "oembed" });
      }
      notes.push(`The oEmbed endpoint answered ${response.status}. Falling back to the page.`);
    } catch {
      notes.push("The oEmbed endpoint did not answer. Falling back to the page.");
    }
  }

  try {
    const response = await fetch(cleaned, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "follow",
      headers: {
        accept: "text/html,application/xhtml+xml",
        "accept-language": "en;q=0.9,id;q=0.8",
        "user-agent": UA,
      },
      cache: "no-store",
    });

    // A redirect could land somewhere private; re-check where we actually ended.
    const landed = linkRejectReason(response.url || cleaned);
    if (landed) {
      return json(
        { ok: false, error: landed, message: "The link redirected somewhere that is not allowed." },
        400,
      );
    }

    if (!response.ok) {
      return json(
        {
          ok: false,
          error: "upstream_status",
          message: `The page answered HTTP ${response.status}. Is the link public?`,
        },
        502,
      );
    }

    const type = response.headers.get("content-type") ?? "";
    if (type && !type.includes("text/html") && !type.includes("xml")) {
      return json(
        { ok: false, error: "not_html", message: `The link returned ${type}, not a page.` },
        422,
      );
    }

    const html = await readCapped(response);
    const draft: LinkDraft = draftFromHtml(cleaned, html);

    if (!draft.title && !draft.coverUrl) {
      return json(
        {
          ok: false,
          error: "empty_page",
          message:
            "The page loaded but published no title or cover. It is probably rendered by JavaScript with no metadata — fill the fields by hand below.",
          partial: draft,
        },
        422,
      );
    }

    return json({ ok: true, draft: { ...draft, notes: [...draft.notes, ...notes] }, via: "html" });
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return json(
      {
        ok: false,
        error: timeout ? "timeout" : "fetch_failed",
        message: timeout
          ? "The page took too long to answer. Try again, or paste a direct template link."
          : "Could not reach that link from the server. Some hosts block server-side reads.",
      },
      timeout ? 504 : 502,
    );
  }
}
