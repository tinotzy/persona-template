"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[persona-template] route error", error);
  }, [error]);

  return (
    <div className="shell flex min-h-[70vh] items-center py-16">
      <div className="w-full rounded-xl border border-line bg-paper shadow-card-lg">
        <div className="flex items-center justify-between gap-3 border-b-[3px] border-ink bg-yellow px-5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em]">Runtime error</p>
          <AlertTriangle className="h-4 w-4" strokeWidth={2.8} />
        </div>
        <div className="p-6 sm:p-10">
          <h1 className="text-display-sm">That panel blew a fuse</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-mute">
            Something failed while rendering this page. The catalog data itself is
            untouched — retry the render, or go back to the index.
          </p>
          {error.digest ? (
            <p className="mt-3 inline-block rounded-xl border border-line bg-paper-dim px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em]">
              Digest {error.digest}
            </p>
          ) : null}
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={reset} className="btn btn-accent">
              <RotateCcw className="h-4 w-4" strokeWidth={3} />
              Try again
            </button>
            <Link href="/explore" className="btn btn-primary">
              Back to the catalog
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
