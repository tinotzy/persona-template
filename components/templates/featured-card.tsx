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
            <span className="tag bg-yellow">Editor&apos;s pick</span>
          </div>

          {template.previewUrl ? (
            <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-xl border border-line bg-ink px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-paper">
              <Play className="h-3 w-3" fill="currentColor" strokeWidth={0} />
              MP4
            </span>
          ) : null}

          <div className="absolute inset-x-0 bottom-0 p-4">
            <h3 className="line-clamp-2 font-display text-2xl leading-[0.95] text-paper sm:text-3xl">
              {template.title}
            </h3>
          </div>
        </div>

        <div className="flex items-stretch justify-between divide-x divide-line border-ink">
          <dl className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 font-mono text-[10px] uppercase tracking-[0.12em]">
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-mute">Ratio</dt>
              <dd className="font-bold">{template.ratio ?? "n/a"}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-mute">Slots</dt>
              <dd className="font-bold">{template.slots ?? "n/a"}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="text-ink-mute">Run</dt>
              <dd className="font-bold">{duration ?? "n/a"}</dd>
            </div>
          </dl>
          <span className="grid w-12 place-items-center bg-yellow">
            <ArrowUpRight className="h-5 w-5" strokeWidth={2.8} />
          </span>
        </div>
      </Link>
    </article>
  );
}
