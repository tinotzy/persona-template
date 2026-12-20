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
        "group relative flex flex-col overflow-hidden rounded-2xl border border-line transition-shadow duration-200 hover:shadow-lift",
        isCapcut ? "bg-blue" : "bg-coral",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-line/70 px-5 py-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-mute">
            Koleksi
          </p>
          <h3 className="mt-1 text-[22px] font-extrabold leading-none tracking-[-0.02em]">
            {meta.name}
          </h3>
        </div>
        <span className="shrink-0 rounded-full border border-line bg-paper px-2.5 py-1 text-[12px] font-bold tabular-nums">
          {count}
        </span>
      </div>

      <p className="px-5 pt-4 text-[13px] leading-relaxed text-ink-soft">{meta.blurb}</p>

      <ul className="mt-4 flex-1 divide-y divide-line/70 border-y border-line/70">
        {samples.length === 0 ? (
          <li className="px-5 py-4 text-[12px] text-ink-mute">
            Belum ada record buat aplikasi ini.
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
                  <span className="mt-0.5 block text-[11px] text-ink-mute">
                    {sample.ratio ?? "rasio n/a"} ·{" "}
                    {sample.slots === null ? "slot n/a" : `${sample.slots} foto`} ·{" "}
                    {formatDuration(sample.durationS) ?? "durasi n/a"}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-ink-mute" strokeWidth={2.2} />
              </Link>
            </li>
          ))
        )}
      </ul>

      <Link
        href={meta.href}
        className="flex items-center justify-between gap-2 bg-paper px-5 py-3.5 text-ink transition-colors hover:bg-paper-dim"
      >
        <span className="text-[13px] font-semibold">
          Lihat {meta.name}
        </span>
        <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
      </Link>
    </article>
  );
}
