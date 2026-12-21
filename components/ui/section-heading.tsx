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
  hrefLabel = "Lihat semua",
  className,
  tone = "ink",
}: SectionHeadingProps) {
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-end gap-4">
          <span
            className={cn(
              "mb-1 inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-[11px] font-bold",
              tone === "paper" ? "bg-paper/15 text-paper" : "bg-accent/10 text-accent",
            )}
          >
            {index}
          </span>
          <h2 className="text-display-md">{title}</h2>
        </div>
        {href ? (
          <Link
            href={href}
            className={cn(
              "group inline-flex items-center gap-1.5 pb-1 text-[13px] font-semibold",
              tone === "paper" ? "text-paper" : "text-accent hover:text-accent-deep",
            )}
          >
            {hrefLabel}
            <ArrowUpRight
              className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              strokeWidth={2.2}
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
