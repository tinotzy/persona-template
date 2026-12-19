import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";

import { CoverImage } from "@/components/templates/cover-image";
import { cn } from "@/lib/cn";
import type { Template } from "@/lib/data/types";
import { formatDuration } from "@/lib/format";

export function AppTag({
  app,
  tone = "app",
  className,
}: {
  app: Template["app"];
  tone?: "app" | "paper";
  className?: string;
}) {
  const styles =
    tone === "paper"
      ? "bg-paper"
      : app === "capcut"
        ? "bg-blue"
        : app === "alight-motion"
          ? "bg-coral"
          : "bg-paper-deep";
  const label = app === "capcut" ? "CAPCUT" : app === "alight-motion" ? "ALIGHT" : "OTHER";
  return <span className={cn("tag", styles, className)}>{label}</span>;
}

interface TemplateCardProps {
  template: Template;
  priority?: boolean;
  className?: string;
}

export function TemplateCard({ template, priority = false, className }: TemplateCardProps) {
  const duration = formatDuration(template.durationS);

  return (
    <article
      data-stagger-item
      className={cn(
        "group relative flex flex-col border-[3px] border-ink bg-paper shadow-hard-sm card-lift hover:shadow-hard",
        className,
      )}
    >
      <Link
        href={`/t/${template.id}`}
        className="flex h-full flex-col focus-visible:outline-none"
        aria-label={`${template.title} — ${template.appLabel} template`}
      >
        <div className="relative aspect-[4/5] overflow-hidden border-b-[3px] border-ink bg-paper-dim">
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
            sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="transition-transform duration-500 ease-[cubic-bezier(0.2,0.9,0.2,1)] group-hover:scale-[1.035]"
          />

          <div className="absolute left-2 top-2 flex flex-col gap-1">
            <AppTag app={template.app} tone="paper" />
            {template.featured ? (
              <span className="tag bg-yellow">Pick</span>
            ) : null}
          </div>

          {template.previewUrl ? (
            <span className="absolute right-2 top-2 grid h-8 w-8 place-items-center border-2 border-ink bg-ink text-paper transition-colors duration-200 group-hover:bg-yellow group-hover:text-ink">
              <Play className="h-3.5 w-3.5 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
              <span className="sr-only">Has an MP4 preview</span>
            </span>
          ) : null}

          {template.ratio ? (
            <span className="absolute bottom-0 right-0 border-l-2 border-t-2 border-ink bg-paper px-2 py-1 font-mono text-[10px] font-bold tracking-[0.08em]">
              {template.ratio}
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col p-3.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 font-sans text-[13.5px] font-semibold leading-snug tracking-tight">
              {template.title}
            </h3>
            <ArrowUpRight
              className="mt-0.5 h-4 w-4 shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              strokeWidth={2.8}
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="tag">
              {template.slots === null ? "slots n/a" : `${template.slots} slots`}
            </span>
            {duration ? <span className="tag">{duration}</span> : null}
            {template.variants.length > 1 ? (
              <span className="tag bg-green">
                {template.variants.length} ratios
              </span>
            ) : null}
          </div>

          <div className="mt-auto flex items-center justify-between gap-2 border-t-2 border-ink/15 pt-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-mute">
            <span>#{template.id}</span>
            <span className="truncate">
              {template.creatorHandle ? `@${template.creatorHandle}` : "creator n/a"}
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
