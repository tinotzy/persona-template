"use client";

import { useMemo, useState } from "react";

import { cn } from "@/lib/cn";
import { posterDataUri } from "@/lib/cover-poster";

interface CoverImageProps {
  src: string | null;
  alt: string;
  className?: string;
  /** Shown inside the fallback tile. */
  appLabel?: string;
  ratio?: string | null;
  /** Loading priority for above-the-fold covers. */
  priority?: boolean;
  sizes?: string;
  /** Metadata used to draw a designed poster when the real cover is missing. */
  posterId?: string;
  title?: string;
  slots?: number | null;
  durationS?: number | null;
}

function appKeyOf(appLabel?: string): string | null {
  if (appLabel === "CapCut") return "capcut";
  if (appLabel === "Alight Motion") return "alight-motion";
  return null;
}

export function CoverImage({
  src,
  alt,
  className,
  appLabel,
  ratio,
  priority = false,
  sizes,
  posterId,
  title,
  slots,
  durationS,
}: CoverImageProps) {
  const [failed, setFailed] = useState(false);

  // Deterministic poster from the record's own metadata: it sits behind the
  // real cover, so a 404 or a blocked host never leaves an empty box.
  const poster = useMemo(() => {
    if (!title) return null;
    return posterDataUri({
      id: posterId ?? title,
      title,
      app: appKeyOf(appLabel),
      ratio: ratio ?? null,
      slots: slots ?? null,
      durationS: durationS ?? null,
    });
  }, [posterId, title, appLabel, ratio, slots, durationS]);

  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={cn("relative h-full w-full overflow-hidden bg-paper-dim", className)}
      style={
        poster
          ? {
              backgroundImage: `url("${poster}")`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined
      }
    >
      {showImage ? (
        // The upstream cover endpoint is a plain WebP; no optimizer hop so it works
        // on any host and never needs a writable cache.
        <img
          src={src as string}
          alt={alt}
          className="h-full w-full object-cover"
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          sizes={sizes}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : poster ? (
        <span className="sr-only">{alt} — sampul dibuat sendiri</span>
      ) : (
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden bg-paper-dim"
          role="img"
          aria-label={`${alt} — sampul nggak tersedia`}
        >
          <div className="absolute inset-0 grid-dots opacity-25" aria-hidden="true" />
          <div className="relative z-10 flex flex-col items-center gap-1 px-3 text-center">
            <span className="rounded-xl border border-line bg-paper px-2 py-1 font-mono text-[9px] uppercase tracking-[0.16em]">
              {appLabel ?? "Template"}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">
              sampul nggak tersedia
            </span>
            {ratio ? <span className="font-display text-lg leading-none">{ratio}</span> : null}
          </div>
        </div>
      )}
    </div>
  );
}
