import Link from "next/link";
import { ArrowDown, ArrowUpRight, Play } from "lucide-react";

import { SplitText } from "@/components/motion/split-text";
import { CoverImage } from "@/components/templates/cover-image";
import { ActionLink } from "@/components/ui/action-link";
import type { Template } from "@/lib/data/types";
import { formatDuration, formatCount, titleOf } from "@/lib/format";

interface HeroProps {
  hero: Template | null;
  capcutCount: number;
  alightCount: number;
  recordCount: number;
  upstreamTotal: number | null;
}

export function Hero({ hero, capcutCount, alightCount, recordCount, upstreamTotal }: HeroProps) {
  return (
    <section className="relative overflow-hidden border-b-[3px] border-ink bg-yellow">
      <div className="pointer-events-none absolute inset-0 grid-dots opacity-[0.14]" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-24 top-[-60px] hidden h-[320px] w-[320px] rounded-full border-[3px] border-ink bg-blue/40 lg:block"
        aria-hidden="true"
      />

      <div className="shell relative grid gap-12 py-12 lg:grid-cols-12 lg:gap-8 lg:py-16 xl:py-20">
        <div className="lg:col-span-7">
          <div data-hero-item className="flex flex-wrap items-center gap-3">
            <span className="tag bg-ink text-paper">Template index</span>
            <span className="eyebrow text-ink/70">
              {formatCount(recordCount)} records online
            </span>
          </div>

          <h1 className="mt-6 text-display-xl uppercase">
            <span data-hero-item className="block">
              Make
            </span>
            <span className="block outline-type">
              <SplitText text="any photo" />
            </span>
            <span data-hero-item className="block">
              a trend
            </span>
          </h1>

          <p data-hero-item className="mt-6 max-w-lg text-base leading-relaxed text-ink/80 sm:text-lg">
            A working index of <strong className="font-bold">CapCut templates</strong> and{" "}
            <strong className="font-bold">Alight Motion presets</strong>. Real metadata,
            real MP4 previews, zero guesswork — pick a project, check the slots, open the
            source.
          </p>

          <div data-hero-item className="mt-8 flex flex-wrap items-center gap-3">
            <ActionLink href="/explore" variant="primary">
              Explore the index
              <ArrowUpRight className="h-4 w-4" strokeWidth={3} />
            </ActionLink>
            <ActionLink href="/capcut" variant="paper">
              CapCut templates
            </ActionLink>
            <ActionLink href="/alight-motion" variant="paper">
              Alight presets
            </ActionLink>
          </div>

          <dl
            data-hero-item
            className="mt-10 grid max-w-xl grid-cols-3 divide-x-[3px] divide-ink border-[3px] border-ink bg-paper"
          >
            <div className="px-3 py-3">
              <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-mute">
                CapCut
              </dt>
              <dd className="mt-1 font-display text-xl leading-none">{capcutCount}</dd>
            </div>
            <div className="px-3 py-3">
              <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-mute">
                Alight
              </dt>
              <dd className="mt-1 font-display text-xl leading-none">{alightCount}</dd>
            </div>
            <div className="px-3 py-3">
              <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-mute">
                Upstream
              </dt>
              <dd className="mt-1 font-display text-xl leading-none">
                {upstreamTotal === null ? "—" : formatCount(upstreamTotal)}
              </dd>
            </div>
          </dl>

          <a
            href="#picks"
            className="mt-8 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink/70 hover:text-ink"
          >
            <ArrowDown className="h-3.5 w-3.5 animate-bob" strokeWidth={3} />
            Scroll for the picks
          </a>
        </div>

        {/* -------------------------------------------------- specimen poster */}
        <div className="relative lg:col-span-5">
          <div
            className="absolute -left-3 top-10 hidden h-20 w-20 rotate-[-10deg] border-[3px] border-ink bg-coral lg:block"
            aria-hidden="true"
          />
          <div data-hero-item className="relative mx-auto w-full max-w-[400px]">
            <div className="relative rotate-[1.4deg] border-[3px] border-ink bg-paper shadow-hard-lg transition-transform duration-300 hover:rotate-0">
              <div className="flex items-center justify-between gap-2 border-b-[3px] border-ink px-3 py-2">
                <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-mute">
                  Specimen
                </span>
                <span className="tag bg-yellow">{hero ? `#${hero.id}` : "—"}</span>
              </div>

              {hero ? (
                <>
                  <Link href={`/t/${hero.id}`} className="group block">
                    <div className="relative aspect-[4/5] overflow-hidden border-b-[3px] border-ink bg-paper-dim">
                      <CoverImage
                        src={hero.coverUrl}
                        alt={`${titleOf(hero)} cover`}
                        appLabel={hero.appLabel}
                        ratio={hero.ratio}
                        posterId={hero.id}
                        title={hero.title}
                        slots={hero.slots}
                        durationS={hero.durationS}
                        priority
                        sizes="(max-width: 1024px) 80vw, 400px"
                        className="transition-transform duration-500 group-hover:scale-[1.02]"
                      />
                      <span className="absolute inset-0 grid place-items-center">
                        <span className="grid h-14 w-14 place-items-center border-[3px] border-ink bg-yellow shadow-hard-sm transition-transform duration-200 group-hover:scale-110">
                          <Play
                            className="h-5 w-5 translate-x-[1px]"
                            fill="currentColor"
                            strokeWidth={0}
                          />
                        </span>
                      </span>
                    </div>
                  </Link>

                  <dl className="divide-y-2 divide-ink/15 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em]">
                    <SpecRow label="App" value={hero.appLabel} />
                    <SpecRow label="Ratio" value={hero.ratio ?? "n/a"} />
                    <SpecRow
                      label="Slots"
                      value={hero.slots === null ? "n/a" : String(hero.slots)}
                    />
                    <SpecRow label="Run" value={formatDuration(hero.durationS) ?? "n/a"} />
                  </dl>

                  <Link
                    href={`/t/${hero.id}`}
                    className="group flex items-center justify-between gap-2 border-t-[3px] border-ink bg-ink px-3 py-3 text-paper"
                  >
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
                      Open case file
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      strokeWidth={3}
                    />
                  </Link>
                </>
              ) : (
                <div className="p-6">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-mute">
                    Snapshot empty — import a catalog to populate the specimen.
                  </p>
                </div>
              )}
            </div>

            <span className="absolute -bottom-4 -right-2 rotate-[-5deg] border-[3px] border-ink bg-green px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] shadow-punch">
              Verified metadata
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-ink-mute">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}
