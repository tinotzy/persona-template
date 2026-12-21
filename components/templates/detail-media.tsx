"use client";

import { useState } from "react";
import { Loader2, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

import { CoverImage } from "@/components/templates/cover-image";
import { cn } from "@/lib/cn";

interface DetailMediaProps {
  coverUrl: string;
  previewUrl: string | null;
  title: string;
  appLabel: string;
  ratio: string | null;
  pageUrl: string;
  templateId: string;
  slots: number | null;
  durationS: number | null;
}

export function DetailMedia({
  coverUrl,
  previewUrl,
  title,
  appLabel,
  ratio,
  pageUrl,
  templateId,
  slots,
  durationS,
}: DetailMediaProps) {
  // The source publishes a real MP4 preview for most records, so the player is
  // the default view instead of a still you have to click.
  const [mode, setMode] = useState<"cover" | "preview">(previewUrl ? "preview" : "cover");
  const [loading, setLoading] = useState(previewUrl !== null);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(true);

  const showPreview = () => {
    if (!previewUrl) return;
    setMode("preview");
    setLoading(true);
    setFailed(false);
  };

  return (
    <div className="rounded-xl border border-line bg-paper shadow-card">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-paper px-3 py-2">
        <div className="flex gap-1.5" role="tablist" aria-label="Template media">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "cover"}
            onClick={() => setMode("cover")}
            className={cn(
              "rounded-xl border border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors",
              mode === "cover" ? "bg-ink text-paper" : "bg-paper hover:bg-yellow",
            )}
          >
            Sampul
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "preview"}
            onClick={showPreview}
            disabled={!previewUrl}
            className={cn(
              "rounded-xl border border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors",
              mode === "preview" ? "bg-ink text-paper" : "bg-paper hover:bg-yellow",
              !previewUrl && "cursor-not-allowed opacity-40 hover:bg-paper",
            )}
          >
            Preview
          </button>
        </div>
        <span className="tag bg-yellow">{ratio ?? "rasio n/a"}</span>
      </div>

      <div className="relative bg-ink">
        {mode === "cover" ? (
          <button
            type="button"
            onClick={showPreview}
            disabled={!previewUrl}
            className={cn(
              "group relative block w-full",
              previewUrl ? "cursor-pointer" : "cursor-default",
            )}
            aria-label={previewUrl ? `Putar preview ${title}` : `Sampul ${title}`}
          >
            <div className="relative aspect-[4/5] max-h-[70vh] w-full overflow-hidden sm:aspect-[3/4]">
              <CoverImage
                src={coverUrl}
                alt={`sampul ${title}`}
                appLabel={appLabel}
                ratio={ratio}
                posterId={templateId}
                title={title}
                slots={slots}
                durationS={durationS}
                priority
                sizes="(max-width: 1024px) 100vw, 60vw"
                className="transition-transform duration-500 group-hover:scale-[1.015]"
              />
            </div>
            {previewUrl ? (
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-paper/90 text-ink shadow-lift backdrop-blur transition-transform duration-200 group-hover:scale-105">
                  <Play className="h-6 w-6 translate-x-[2px]" fill="currentColor" strokeWidth={0} />
                </span>
              </span>
            ) : null}
            {previewUrl ? (
              <span className="absolute bottom-3 left-3 rounded-xl border border-line bg-paper px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em]">
                Muted preview
              </span>
            ) : null}
          </button>
        ) : null}

        {mode === "preview" && previewUrl ? (
          <div className="relative">
            {loading && !failed ? (
              <div className="absolute inset-0 z-10 grid place-items-center bg-ink/60">
                <Loader2 className="h-7 w-7 animate-spin text-paper" strokeWidth={2.6} />
              </div>
            ) : null}
            <video
              key={previewUrl}
              src={previewUrl}
              poster={coverUrl}
              autoPlay
              muted={muted}
              loop
              playsInline
              preload="metadata"
              onLoadedData={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setFailed(true);
              }}
              className="mx-auto max-h-[70vh] w-full bg-ink object-contain"
            >
              Browser kamu nggak bisa memutar preview MP4 ini.
            </video>
            {!failed ? (
              <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMuted((value) => !value)}
                  aria-pressed={!muted}
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink/70 px-3 py-1.5 text-[11px] font-semibold text-paper backdrop-blur transition-colors hover:bg-ink/85"
                >
                  {muted ? (
                    <VolumeX className="h-3.5 w-3.5" strokeWidth={2.4} />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" strokeWidth={2.4} />
                  )}
                  {muted ? "Bisu" : "Suara aktif"}
                </button>
                <span className="rounded-full bg-ink/70 px-3 py-1.5 text-[11px] font-medium text-paper backdrop-blur">
                  Preview sumber, diputar berulang
                </span>
              </div>
            ) : null}
            {failed ? (
              <div className="absolute inset-0 grid place-items-center bg-ink/85 px-6 text-center">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-paper/80">
                    Preview-nya gagal dimuat.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={showPreview}
                      className="btn btn-accent h-10 px-3"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={3} />
                      Coba lagi
                    </button>
                    <a
                      href={pageUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="btn btn-paper h-10 px-3"
                    >
                      Buka sumber
                    </a>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === "cover" && !previewUrl ? (
          <div className="border-t border-line bg-paper-dim px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
              Sumbernya nggak menerbitkan preview MP4 buat template ini.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
