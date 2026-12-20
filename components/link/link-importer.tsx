"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Link2, Loader2, ScanSearch, ShieldAlert, Wand2 } from "lucide-react";

import { CoverImage } from "@/components/templates/cover-image";
import { TemplateEditor } from "@/components/templates/template-editor";
import { cn } from "@/lib/cn";
import { draftIdFor, type LinkDraft } from "@/lib/link/parse";

interface ProbeResponse {
  ok: boolean;
  draft?: LinkDraft;
  partial?: LinkDraft;
  via?: string;
  error?: string;
  message?: string;
}

const EXAMPLES = [
  "https://www.capcut.com/t/166",
  "https://alightmotion.com/share/preset/",
  "https://www.tiktok.com/@someone/video/",
];

export function LinkImporter() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<LinkDraft | null>(null);
  const [partial, setPartial] = useState<LinkDraft | null>(null);
  const [via, setVia] = useState<string | null>(null);

  const [slots, setSlots] = useState(3);
  const [ratio, setRatio] = useState("9:16");
  const [duration, setDuration] = useState("");
  const [ready, setReady] = useState(false);
  const [manual, setManual] = useState(false);

  const probe = async (target: string) => {
    const value = target.trim();
    if (!value) {
      setError("Paste a link first.");
      return;
    }
    setLoading(true);
    setError(null);
    setDraft(null);
    setPartial(null);
    setReady(false);
    try {
      const response = await fetch(`/api/link?url=${encodeURIComponent(value)}`, {
        headers: { accept: "application/json" },
      });
      const payload = (await response.json()) as ProbeResponse;
      if (!payload.ok || !payload.draft) {
        setError(payload.message ?? "That link could not be read.");
        if (payload.partial) {
          setPartial(payload.partial);
          setDraft({ ...payload.partial, title: payload.partial.title ?? null });
        }
        return;
      }
      const next = payload.draft;
      setDraft(next);
      setVia(payload.via ?? null);
      setSlots(next.slots ?? 3);
      setRatio(next.ratio ?? "9:16");
      setDuration(next.durationS ? String(next.durationS) : "");
    } catch {
      setError("The probe request failed. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const sourceUrl = draft?.sourceUrl ?? "";

  const draftId = useMemo(
    () => (draft ? draftIdFor({ ...draft, sourceUrl }) : "link-draft"),
    [draft, sourceUrl],
  );

  const durationValue = duration.trim() === "" ? null : Number(duration);
  const durationSafe =
    durationValue !== null && Number.isFinite(durationValue) && durationValue > 0
      ? Math.min(60, durationValue)
      : null;

  return (
    <div className="space-y-5">
      {/* ------------------------------------------------------------- input */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void probe(url);
        }}
        className="rounded-xl border border-line bg-paper shadow-card"
      >
        <div className="flex items-center justify-between gap-2 border-b-[3px] border-ink bg-blue px-3 py-2">
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
            <Link2 className="h-3.5 w-3.5" strokeWidth={3} />
            Paste a template link
          </span>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/70">
            CapCut · Alight Motion · TikTok · YouTube
          </span>
        </div>

        <div className="grid gap-2 p-3 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className="sr-only">Template or video link</span>
            <input
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://www.capcut.com/t/…"
              spellCheck={false}
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-line bg-paper px-3 font-mono text-[12px] outline-none focus:bg-yellow/30"
            />
          </label>
          <button type="submit" disabled={loading} className="btn btn-primary h-11 disabled:opacity-60">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
            ) : (
              <ScanSearch className="h-4 w-4" strokeWidth={2.8} />
            )}
            {loading ? "Reading…" : "Read link"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t-[3px] border-ink px-3 py-2">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink/60">
            Shape of a link
          </span>
          {EXAMPLES.map((example) => (
            <code
              key={example}
              className="rounded-xl border border-line bg-paper-dim px-1.5 py-0.5 font-mono text-[9px]"
            >
              {example}
            </code>
          ))}
        </div>

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 border-t-[3px] border-ink bg-coral px-3 py-2 text-[11px] leading-relaxed"
          >
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2.8} />
            {error}
          </p>
        ) : null}
      </form>

      {/* ------------------------------------------------------------- draft */}
      {draft ? (
        <div className="rounded-xl border border-line bg-paper shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-ink bg-yellow px-3 py-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
              Draft record
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="tag bg-paper">{draft.appLabel}</span>
              <span className="tag bg-ink text-paper">{draft.sourceHost || "unknown host"}</span>
              {via ? <span className="tag bg-paper">via {via}</span> : null}
            </div>
          </div>

          <div className="grid gap-3 p-3 sm:grid-cols-[160px_1fr]">
            <div className="aspect-[4/5] w-full overflow-hidden border border-line">
              <CoverImage
                src={draft.coverUrl}
                alt={draft.title ?? "Link draft cover"}
                appLabel={draft.appLabel}
                ratio={draft.ratio}
                posterId={draftId}
                title={draft.title ?? "Untitled link draft"}
                slots={slots}
                durationS={durationSafe}
                sizes="160px"
                priority
              />
            </div>

            <div className="min-w-0">
              <h3 className="font-display text-xl leading-tight">
                {draft.title ?? "Untitled — the page published no title"}
              </h3>
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ink/60">
                {draft.ratio ?? "ratio n/a"} ·{" "}
                {draft.durationS ? `${draft.durationS.toFixed(1)}s` : "runtime n/a"} ·{" "}
                {draft.width && draft.height ? `${draft.width}×${draft.height}` : "dimensions n/a"}
              </p>

              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <label className="block">
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70">
                    Photo slots
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={slots}
                    onChange={(event) => {
                      setSlots(Math.max(1, Math.min(12, Number(event.target.value) || 1)));
                      setReady(false);
                    }}
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-paper px-2 font-mono text-[12px]"
                  />
                </label>
                <label className="block">
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70">
                    Aspect ratio
                  </span>
                  <select
                    value={ratio}
                    onChange={(event) => {
                      setRatio(event.target.value);
                      setReady(false);
                    }}
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-paper px-2 font-mono text-[12px]"
                  >
                    {["9:16", "16:9", "4:5", "1:1", "3:4", "4:3"].map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/70">
                    Runtime (s)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    step={0.5}
                    value={duration}
                    placeholder="auto"
                    onChange={(event) => {
                      setDuration(event.target.value);
                      setReady(false);
                    }}
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-paper px-2 font-mono text-[12px]"
                  />
                </label>
              </div>

              {draft.templateLink ? (
                <div className="mt-2 rounded-xl border border-line bg-green px-2 py-1.5">
                  <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em]">
                    Template link found in the caption
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <a
                      href={draft.templateLink}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="underline-link font-mono text-[10px]"
                    >
                      {draft.templateLink}
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setUrl(draft.templateLink ?? "");
                        void probe(draft.templateLink ?? "");
                      }}
                      className="btn btn-sm btn-paper"
                    >
                      Read it
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="mt-2 rounded-xl border border-line bg-paper-dim px-2 py-1.5">
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.14em]">
                  What the source actually published
                </p>
                <ul className="mt-1 space-y-0.5">
                  {draft.notes.map((note, index) => (
                    <li
                      key={index}
                      className="flex gap-1.5 text-[11px] leading-relaxed text-ink/75"
                    >
                      <span aria-hidden="true">·</span>
                      {note}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setReady(true);
                    setManual(true);
                  }}
                  className={cn("btn btn-sm btn-primary", ready && "bg-green")}
                >
                  <Wand2 className="h-3.5 w-3.5" strokeWidth={3} />
                  {ready ? "Workbench is open below" : "Open the workbench"}
                </button>
                <a
                  href={draft.sourceUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="btn btn-sm btn-paper"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={3} />
                  Open the source
                </a>
                {partial ? (
                  <button
                    type="button"
                    onClick={() => {
                      setManual(true);
                      setReady(true);
                    }}
                    className="btn btn-sm btn-paper"
                  >
                    Continue by hand
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* --------------------------------------------------------- workbench */}
      {draft && ready ? (
        <section id="workbench" className="scroll-mt-24">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg">Workbench for this draft</h2>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink/60">
              not saved to the catalog · {slots} slots · {ratio}
            </p>
          </div>
          <TemplateEditor
            templateId={draftId}
            slotCount={slots}
            ratio={ratio}
            width={null}
            height={null}
            durationS={durationSafe}
            appLabel={draft.appLabel}
            sourceEditorUrl={draft.sourceUrl}
          />
        </section>
      ) : null}

      {!draft && !loading && !manual ? (
        <p className="border border-dashed border-ink/40 px-3 py-6 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-ink/50">
          Nothing read yet — paste a link above
        </p>
      ) : null}
    </div>
  );
}
