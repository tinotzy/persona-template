import Link from "next/link";
import { ArrowUpRight, Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="shell flex min-h-[70vh] items-center py-16">
      <div className="w-full overflow-hidden rounded-2xl border border-line bg-paper shadow-card">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-coral/60 px-5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">Error 404</p>
          <Compass className="h-4 w-4 text-ink-mute" strokeWidth={2.2} />
        </div>
        <div className="p-6 sm:p-10">
          <p className="text-[18vw] font-extrabold leading-[0.8] tracking-[-0.04em] text-accent/20 sm:text-[9rem]">
            404
          </p>
          <h1 className="mt-4 text-display-sm">Record ini nggak ada di indeks</h1>
          <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-mute">
            Template yang kamu cari nggak ada di sumber, atau sudah dihapus dari snapshot.
            Katalognya tetap terbuka — mulai dari indeks lengkap atau langsung ke aplikasinya.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/explore" className="btn btn-primary">
              Buka katalog
              <ArrowUpRight className="h-4 w-4" strokeWidth={2.4} />
            </Link>
            <Link href="/capcut" className="btn btn-paper">
              Template CapCut
            </Link>
            <Link href="/alight-motion" className="btn btn-paper">
              Preset Alight
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
