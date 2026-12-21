import Link from "next/link";
import { Images } from "lucide-react";

import { CoverImage } from "@/components/templates/cover-image";
import { PreviewVideo } from "@/components/templates/preview-video";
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
      ? "bg-paper/90 text-ink backdrop-blur"
      : app === "capcut"
        ? "bg-blue text-ink"
        : app === "alight-motion"
          ? "bg-coral text-ink"
          : "bg-paper-deep text-ink";
  const label = app === "capcut" ? "CapCut" : app === "alight-motion" ? "Alight" : "Template";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-line px-2 py-[3px] text-[10px] font-semibold leading-none tracking-[0.02em]",
        styles,
        className,
      )}
    >
      {label}
    </span>
  );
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
        "group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-paper transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lift",
        className,
      )}
    >
      <Link
        href={`/t/${template.id}`}
        className="flex h-full flex-col focus-visible:outline-none"
        aria-label={`${template.title} — ${template.appLabel} template`}
      >
        <div className="relative aspect-[4/5] overflow-hidden bg-paper-dim">
          <CoverImage
            src={template.coverUrl}
            alt={`sampul ${template.title}`}
            appLabel={template.appLabel}
            ratio={template.ratio}
            posterId={template.id}
            title={template.title}
            slots={template.slots}
            durationS={template.durationS}
            priority={priority}
            sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />

          {template.previewUrl ? (
            // Muted, looping preview of the record itself — same clip the source
            // publishes, played in place instead of a separate page.
            <PreviewVideo
              src={template.previewUrl}
              poster={template.coverUrl}
              threshold={0.4}
              className="absolute inset-0 opacity-0 transition-opacity duration-300 ease-out data-[playing=true]:opacity-100"
            />
          ) : null}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink/55 to-transparent" />

          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            <AppTag app={template.app} tone="paper" />
            {template.featured ? (
              <span className="rounded-full bg-ink/85 px-2 py-[3px] text-[10px] font-semibold leading-none text-paper backdrop-blur">
                Pilihan
              </span>
            ) : null}
          </div>

          <div className="absolute inset-x-2 bottom-2 flex items-end justify-between gap-2">
            {template.slots !== null ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-paper/95 px-2 py-1 text-[10px] font-semibold leading-none text-ink shadow-punch backdrop-blur">
                <Images className="h-3 w-3" strokeWidth={2.4} />
                {template.slots} foto
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-paper/90 px-2 py-1 text-[10px] font-medium leading-none text-ink-mute backdrop-blur">
                slot n/a
              </span>
            )}

            {duration ? (
              <span className="rounded-full bg-ink/80 px-2 py-1 text-[10px] font-semibold leading-none text-paper backdrop-blur">
                {duration}
              </span>
            ) : null}
          </div>

          {template.previewUrl ? (
            <span className="sr-only">Memutar preview MP4 milik sumbernya, tanpa suara.</span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-3">
          <h3 className="line-clamp-2 text-[13.5px] font-semibold leading-snug tracking-[-0.01em]">
            {template.title}
          </h3>
          <div className="mt-auto flex items-center justify-between gap-2 text-[11px] text-ink-mute">
            <span className="truncate">
              {template.creatorHandle ? `@${template.creatorHandle}` : template.ratio ?? "rasio n/a"}
            </span>
            <span className="shrink-0 tabular-nums">#{template.id}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}
