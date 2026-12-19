import Link from "next/link";
import { ArrowUpRight, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="shell flex min-h-[70vh] items-center py-16">
      <div className="w-full border-[3px] border-ink bg-paper shadow-hard-lg">
        <div className="flex items-center justify-between gap-3 border-b-[3px] border-ink bg-coral px-5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em]">Error 404</p>
          <Compass className="h-4 w-4" strokeWidth={2.8} />
        </div>
        <div className="p-6 sm:p-10">
          <p className="font-display text-[18vw] leading-[0.8] tracking-[-0.04em] sm:text-[10rem]">
            404
          </p>
          <h1 className="mt-4 text-display-sm uppercase">This record isn’t in the index</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-mute">
            The template you asked for either does not exist upstream or was removed
            from the snapshot. The catalog is still open — start from the full index
            or jump straight to an application.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/explore" className="btn btn-primary">
              Open the catalog
              <ArrowUpRight className="h-4 w-4" strokeWidth={3} />
            </Link>
            <Link href="/capcut" className="btn btn-paper">
              CapCut templates
            </Link>
            <Link href="/alight-motion" className="btn btn-paper">
              Alight presets
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
