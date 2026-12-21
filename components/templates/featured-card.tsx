import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";

import { CoverImage } from "@/components/templates/cover-image";
import { AppTag } from "@/components/templates/template-card";
import { cn } from "@/lib/cn";
import type { Template } from "@/lib/data/types";
import { formatDuration } from "@/lib/format";

interface FeaturedCardProps {
  template: Template;
  className?: string;
  priority?: boolean;
}

/** Large editorial card used for the lead pick on the home page. */
export function FeaturedCard({ template, className, priority = true }: FeaturedCardProps) {
  const duration = formatDuration(template.durationS);

  return (
    <article
      data-stagger-item
      className={cn(
        "group relative rounded-xl border border-line bg-paper shadow-card card-lift hover:shadow-card-lg",
        className,
      )}
    >
      <Link href={`/t/${template.id}`} className="flex h-full flex-col">
        <div className="relative flex-1 overflow-hidden border-b-[3px] border-ink bg-paper-dim">
          <CoverImage
            src={template.coverUrl}
            alt={`${template.title} cover`}
            appLabel={template.appLabel}
            ratio={template.ratio}
            posterId={template.id}
            title={template.title}
            slots={template.slots}
            durationS={template.durationS}
            priority={priority}
            sizes="(max-width: 1024px) 100vw, 40vw"
            className="min-h-[280px] transition-transform duration-700 ease-[cubic-bezier(0.2,0.9,0.2,1)] group-hover:scale-[1.03] sm:min-h-[360px] lg:min-h-full"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <AppTag app={template.app} tone="paper" />
            <span className="rounded-full bg-ink/85 px-2 py-[3px] text-[10px] font-semibold leading-none text-paper backdrop-blur">
              Pilihan editor
            </span>
          </div>

          {template.previewUrl ? (
            <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-ink/80 px-2.5 py-1 text-[10px] font-semibold text-paper backdrop-blur">
              <Play className="h-3 w-3" fill="currentColor" strokeWidth={0} />
              Preview
            </span>
          ) : null}

          <div className="absolute inset-x-0 bottom-0 p-4">
            <h3 className="line-clamp-2 text-[19px] font-extrabold leading-tight text-paper sm:text-[24px]">
              {template.title}
            </h3>
          </div>
        </div>

        <div className="flex items-stretch justify-between divide-x divide-line border-line">
          <dl className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[11.5px] text-ink-mute">
            <div className="flex items-center gap-1.5">
              <dt>Rasio</dt>
              <dd className="font-semibold text-ink">{template.ratio ?? "n/a"}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt>Slot</dt>
              <dd className="font-semibold text-ink">{template.slots ?? "n/a"}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt>Durasi</dt>
              <dd className="font-semibold text-ink">{duration ?? "n/a"}</dd>
            </div>
          </dl>
          <span className="grid w-12 place-items-center bg-accent/10 text-accent">
            <ArrowUpRight className="h-5 w-5" strokeWidth={2.2} />
          </span>
        </div>
      </Link>
    </article>
  );
}
