"use client";

import { useState } from "react";

import { cn } from "@/lib/cn";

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
}

export function CoverImage({
  src,
  alt,
  className,
  appLabel,
  ratio,
  priority = false,
  sizes,
}: CoverImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={cn(
          "relative flex h-full w-full items-center justify-center overflow-hidden bg-paper-dim",
          className,
        )}
        role="img"
        aria-label={`${alt} — cover unavailable`}
      >
        <div className="absolute inset-0 grid-dots opacity-25" aria-hidden="true" />
        <div className="relative z-10 flex flex-col items-center gap-1 px-3 text-center">
          <span className="border-2 border-ink bg-paper px-2 py-1 font-mono text-[9px] uppercase tracking-[0.16em]">
            {appLabel ?? "Template"}
          </span>
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">
            cover unavailable
          </span>
          {ratio ? (
            <span className="font-display text-lg leading-none">{ratio}</span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    // The upstream cover endpoint is a plain WebP; no optimizer hop so it works
    // on any host and never needs a writable cache.
    <img
      src={src}
      alt={alt}
      className={cn("h-full w-full object-cover", className)}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      sizes={sizes}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
