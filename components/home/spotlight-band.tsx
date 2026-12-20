import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { CoverImage } from "@/components/templates/cover-image";
import { ActionLink } from "@/components/ui/action-link";
import type { Template } from "@/lib/data/types";
import { formatDuration, titleOf } from "@/lib/format";

interface SpotlightBandProps {
  template: Template;
  note: string;
  updatedAt: string;
}

export function SpotlightBand({ template, note, updatedAt }: SpotlightBandProps) {
  return (
    <section
      aria-labelledby="spotlight-heading"
      className="mt-20 border-y-[3px] border-ink bg-blue"
      data-reveal
    >
      <div className="shell grid gap-10 py-12 lg:grid-cols-12 lg:items-center lg:py-14">
        <div className="lg:col-span-7">
          <div className="flex items-center gap-3">
            <span className="tag bg-ink text-paper">Desk note</span>
            <span className="eyebrow text-ink/75">Spotlight · #{template.id}</span>
          </div>

          <blockquote
            id="spotlight-heading"
            className="mt-5 font-display text-[clamp(1.6rem,3.6vw,2.8rem)] uppercase leading-[0.98] tracking-[-0.02em]"
          >
            “{note}”
          </blockquote>

          <div className="mt-6 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-yellow font-display text-xs">
              PT
            </span>
            <div className="leading-tight">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em]">
                Persona Template desk
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink/75">
                Updated {updatedAt}
              </p>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <ActionLink href={`/t/${template.id}`} variant="primary">
              Read the record
              <ArrowUpRight className="h-4 w-4" strokeWidth={3} />
            </ActionLink>
            <ActionLink href="/explore" variant="paper">
              Keep browsing
            </ActionLink>
          </div>
        </div>

        <div className="lg:col-span-5">
          <Link
            href={`/t/${template.id}`}
            className="group mx-auto block w-full max-w-[360px] rotate-[1.2deg] rounded-xl border border-line bg-paper p-2 shadow-card-lg transition-transform duration-300 hover:rotate-0 lg:ml-auto"
          >
            <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-line bg-paper-dim">
              <CoverImage
                src={template.coverUrl}
                alt={`${titleOf(template)} cover`}
                appLabel={template.appLabel}
                ratio={template.ratio}
                posterId={template.id}
                title={template.title}
                slots={template.slots}
                durationS={template.durationS}
                sizes="(max-width: 1024px) 80vw, 360px"
                className="transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-2 py-1.5">
              <span className="min-w-0 truncate font-sans text-[12px] font-semibold">
                {template.title}
              </span>
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-mute">
                {formatDuration(template.durationS) ?? "run n/a"}
              </span>
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
}
