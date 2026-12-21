import Link from "next/link";
import { ArrowRight, Link2, Play, Sparkles } from "lucide-react";

import { CoverImage } from "@/components/templates/cover-image";
import { PreviewVideo } from "@/components/templates/preview-video";
import type { Template } from "@/lib/data/types";
import { formatCount } from "@/lib/format";

interface HeroProps {
  hero: Template | null;
  capcutCount: number;
  alightCount: number;
  recordCount: number;
  upstreamTotal: number | null;
}

export function Hero({ hero, capcutCount, alightCount, recordCount }: HeroProps) {
  return (
    <section className="relative overflow-hidden border-b border-line bg-paper">
      <div
        className="pointer-events-none absolute -left-32 -top-40 h-[420px] w-[420px] rounded-full bg-accent/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-24 top-24 h-[380px] w-[380px] rounded-full bg-blue/70 blur-3xl"
        aria-hidden="true"
      />

      <div className="shell relative grid items-center gap-10 py-14 lg:grid-cols-12 lg:gap-12 lg:py-20">
        <div className="lg:col-span-7">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper-dim px-3 py-1.5 text-[11px] font-semibold text-ink-mute">
            <Sparkles className="h-3.5 w-3.5 text-accent" strokeWidth={2.4} />
            {formatCount(recordCount)} template &amp; presets
          </span>

          <h1 className="mt-5 text-display-xl tracking-[-0.03em]">
            Pakai template viral
            <br />
            <span className="text-accent">dengan fotomu sendiri</span>
          </h1>

          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-mute sm:text-base">
            Pilih template CapCut atau preset Alight Motion, masukkan fotomu, atur posisinya,
            lalu simpan videonya. Semua diproses di perangkatmu — tidak ada foto yang diunggah.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <Link
              href="/from-link"
              className="group flex items-start gap-3 rounded-2xl border border-line bg-paper p-4 shadow-card transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Link2 className="h-5 w-5" strokeWidth={2.4} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-[14px] font-bold">
                  Bikin template dari link
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
                <span className="mt-1 block text-[12.5px] leading-relaxed text-ink-mute">
                  Tempel link CapCut, Alight Motion, TikTok, atau YouTube.
                </span>
              </span>
            </Link>

            <Link
              href="#picks"
              className="group flex items-start gap-3 rounded-2xl border border-line bg-paper p-4 shadow-card transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue text-ink">
                <Play className="h-4 w-4 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-[14px] font-bold">
                  Pakai template yang sudah ada
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
                <span className="mt-1 block text-[12.5px] leading-relaxed text-ink-mute">
                  Ganti foto di template pilihan, langsung dari browser.
                </span>
              </span>
            </Link>
          </div>

          <dl className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 text-[12px] text-ink-mute">
            <div className="flex items-baseline gap-1.5">
              <dt>CapCut</dt>
              <dd className="text-[15px] font-bold text-ink">{formatCount(capcutCount)}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Alight Motion</dt>
              <dd className="text-[15px] font-bold text-ink">{formatCount(alightCount)}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Total</dt>
              <dd className="text-[15px] font-bold text-ink">{formatCount(recordCount)}</dd>
            </div>
          </dl>
        </div>

        {/* ------------------------------------------------------ specimen card */}
        <div className="lg:col-span-5">
          <div className="relative mx-auto w-full max-w-[360px]">
            {hero ? (
              <Link
                href={`/t/${hero.id}`}
                className="group block overflow-hidden rounded-3xl border border-line bg-paper shadow-lift"
              >
                <div className="relative aspect-[4/5]">
                  <CoverImage
                    src={hero.coverUrl}
                    alt={`sampul ${hero.title}`}
                    appLabel={hero.appLabel}
                    ratio={hero.ratio}
                    posterId={hero.id}
                    title={hero.title}
                    slots={hero.slots}
                    durationS={hero.durationS}
                    priority
                    sizes="(max-width: 1024px) 80vw, 360px"
                    className="transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  {hero.previewUrl ? (
                    <PreviewVideo
                      src={hero.previewUrl}
                      poster={hero.coverUrl}
                      threshold={0.3}
                      className="absolute inset-0 opacity-0 transition-opacity duration-300 data-[playing=true]:opacity-100"
                    />
                  ) : (
                    <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper/90 text-ink shadow-lift backdrop-blur">
                      <Play className="h-5 w-5 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-bold">{hero.title}</p>
                    <p className="mt-0.5 text-[11px] text-ink-mute">
                      {hero.appLabel} · {hero.slots === null ? "slot n/a" : `${hero.slots} foto`}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-[11px] font-semibold text-paper">
                    Pakai
                  </span>
                </div>
              </Link>
            ) : (
              <div className="rounded-3xl border border-line bg-paper p-6 text-center text-sm text-ink-mute">
                Catalog sedang kosong.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
