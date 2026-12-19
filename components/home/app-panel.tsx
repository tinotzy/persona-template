import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/cn";
import type { Template } from "@/lib/data/types";
import { APP_META, type AppSlug } from "@/lib/site";
import { formatDuration } from "@/lib/format";

interface AppPanelProps {
  app: AppSlug;
  count: number;
  samples: Template[];
  className?: string;
}

export function AppPanel({ app, count, samples, className }: AppPanelProps) {
  const meta = APP_META[app];
  const isCapcut = app === "capcut";

  return (
    <article
      className={cn(
        "group relative flex flex-col border-[3px] border-ink shadow-hard card-lift hover:shadow-hard-lg",
        isCapcut ? "bg-blue" : "bg-coral",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b-[3px] border-ink px-5 py-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink/60">
            Collection
          </p>
          <h3 className="mt-1 font-display text-3xl uppercase leading-none sm:text-4xl">
            {meta.name}
          </h3>
        </div>
        <span className="shrink-0 border-2 border-ink bg-paper px-2 py-1 font-mono text-[11px] font-bold">
          {count}
        </span>
      </div>

      <p className="px-5 pt-4 text-sm leading-relaxed text-ink/75">{meta.blurb}</p>

      <ul className="mt-4 flex-1 divide-y-2 divide-ink/20 border-y-2 border-ink/20">
        {samples.length === 0 ? (
          <li className="px-5 py-4 font-mono text-[10px] uppercase tracking-[0.14em] text-ink/60">
            No records captured for this app yet.
          </li>
        ) : (
          samples.map((sample) => (
            <li key={sample.id}>
              <Link
                href={`/t/${sample.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-paper/50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-sans text-[13px] font-semibold">
                    {sample.title}
                  </span>
                  <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-ink/55">
                    {sample.ratio ?? "ratio n/a"} ·{" "}
                    {sample.slots === null ? "slots n/a" : `${sample.slots} slots`} ·{" "}
                    {formatDuration(sample.durationS) ?? "run n/a"}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.8} />
              </Link>
            </li>
          ))
        )}
      </ul>

      <Link
        href={meta.href}
        className="flex items-center justify-between gap-2 bg-ink px-5 py-3.5 text-paper"
      >
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em]">
          Browse {meta.name}
        </span>
        <ArrowRight className="h-4 w-4" strokeWidth={3} />
      </Link>
    </article>
  );
}
