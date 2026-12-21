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
      className="mt-20 border-y border-line bg-blue/60"
      data-reveal
    >
      <div className="shell grid gap-10 py-12 lg:grid-cols-12 lg:items-center lg:py-14">
        <div className="lg:col-span-7">
          <div className="flex items-center gap-3">
            <span className="tag bg-ink text-paper">Catatan redaksi</span>
            <span className="eyebrow text-ink/75">Spotlight · #{template.id}</span>
          </div>

          <blockquote
            id="spotlight-heading"
            className="mt-5 text-[clamp(1.35rem,3vw,2.2rem)] font-bold leading-[1.15] tracking-[-0.02em]"
          >
            “{note}”
          </blockquote>

          <div className="mt-6 flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-ink text-[12px] font-bold text-paper">
              P
            </span>
            <div className="leading-tight">
              <p className="text-[12px] font-semibold">Redaksi Persona Template</p>
              <p className="text-[11px] text-ink-mute">Diperbarui {updatedAt}</p>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <ActionLink href={`/t/${template.id}`} variant="primary">
              Baca record-nya
              <ArrowUpRight className="h-4 w-4" strokeWidth={2.4} />
            </ActionLink>
            <ActionLink href="/explore" variant="paper">
              Lanjut lihat-lihat
            </ActionLink>
          </div>
        </div>

        <div className="lg:col-span-5">
          <Link
            href={`/t/${template.id}`}
            className="group mx-auto block w-full max-w-[360px] overflow-hidden rounded-2xl border border-line bg-paper shadow-card transition-shadow duration-200 hover:shadow-lift lg:ml-auto"
          >
            <div className="relative aspect-[4/5] overflow-hidden bg-paper-dim">
              <CoverImage
                src={template.coverUrl}
                alt={`sampul ${titleOf(template)}`}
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
            <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5">
              <span className="min-w-0 truncate font-sans text-[12px] font-semibold">
                {template.title}
              </span>
              <span className="shrink-0 text-[11px] font-medium text-ink-mute">
                {formatDuration(template.durationS) ?? "durasi n/a"}
              </span>
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
}
