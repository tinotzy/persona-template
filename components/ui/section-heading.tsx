import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { cn } from "@/lib/cn";

interface SectionHeadingProps {
  index: string;
  title: string;
  description?: string;
  href?: string;
  hrefLabel?: string;
  className?: string;
  tone?: "ink" | "paper";
}

export function SectionHeading({
  index,
  title,
  description,
  href,
  hrefLabel = "View all",
  className,
  tone = "ink",
}: SectionHeadingProps) {
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-end gap-4">
          <span
            className={cn(
              "mb-1 inline-flex h-9 min-w-9 items-center justify-center border-2 border-current px-1.5 font-mono text-xs font-bold tracking-widest",
              tone === "paper" ? "text-paper" : "text-ink",
            )}
          >
            {index}
          </span>
          <h2 className="text-display-md uppercase">{title}</h2>
        </div>
        {href ? (
          <Link
            href={href}
            className={cn(
              "group inline-flex items-center gap-2 border-b-[3px] border-current pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em]",
              tone === "paper" ? "text-paper" : "text-ink",
            )}
          >
            {hrefLabel}
            <ArrowUpRight
              className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              strokeWidth={2.6}
            />
          </Link>
        ) : null}
      </div>
      {description ? (
        <p
          className={cn(
            "max-w-prose text-sm leading-relaxed",
            tone === "paper" ? "text-paper/70" : "text-ink-mute",
          )}
        >
          {description}
        </p>
      ) : null}
      <div className={cn("rule", tone === "paper" && "border-paper/30")} />
    </div>
  );
}
