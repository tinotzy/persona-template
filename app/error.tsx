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
      <div className="w-full overflow-hidden rounded-2xl border border-line bg-paper shadow-card">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-coral/60 px-5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">Error runtime</p>
          <AlertTriangle className="h-4 w-4 text-ink-mute" strokeWidth={2.2} />
        </div>
        <div className="p-6 sm:p-10">
          <h1 className="text-display-sm">Ada yang gagal dimuat</h1>
          <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-mute">
            Ada error waktu merender halaman ini. Data katalognya aman — coba render ulang,
            atau balik ke indeks.
          </p>
          {error.digest ? (
            <p className="mt-3 inline-block rounded-full border border-line bg-paper-dim px-2.5 py-1 font-mono text-[10px] text-ink-mute">
              Digest {error.digest}
            </p>
          ) : null}
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={reset} className="btn btn-accent">
              <RotateCcw className="h-4 w-4" strokeWidth={2.4} />
              Coba lagi
            </button>
            <Link href="/explore" className="btn btn-primary">
              Balik ke katalog
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
