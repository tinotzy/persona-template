import Link from "next/link";

import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";

interface Fact {
  label: string;
  value: string;
}

interface CollectionHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  accent?: "yellow" | "blue" | "coral";
  facts?: Fact[];
  breadcrumb?: { href: string; label: string }[];
}

const ACCENTS = {
  yellow: "bg-yellow",
  blue: "bg-blue",
  coral: "bg-coral",
} as const;

export function CollectionHeader({
  eyebrow,
  title,
  description,
  accent = "yellow",
  facts = [],
  breadcrumb = [],
}: CollectionHeaderProps) {
  return (
    <header className={cn("relative overflow-hidden border-b-[3px] border-ink", ACCENTS[accent])}>
      <div
        className="pointer-events-none absolute inset-0 grid-dots-soft opacity-20"
        aria-hidden="true"
      />
      <div className="shell relative py-10 sm:py-12">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink/75 hover:text-ink"
          >
            Home
          </Link>
          {breadcrumb.map((crumb) => (
            <span key={crumb.href} className="flex items-center gap-2">
              <span aria-hidden="true" className="font-mono text-[10px] text-ink/40">
                /
              </span>
              <Link
                href={crumb.href}
                className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink/75 hover:text-ink"
              >
                {crumb.label}
              </Link>
            </span>
          ))}
          <span aria-hidden="true" className="font-mono text-[10px] text-ink/40">
            /
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em]">{eyebrow}</span>
        </nav>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-end">
          <div>
            <h1 data-hero-item className="text-display-lg uppercase">
              {title}
            </h1>
            <p data-hero-item className="mt-4 max-w-xl text-sm leading-relaxed text-ink/75 sm:text-base">
              {description}
            </p>
          </div>

          {facts.length > 0 ? (
            <dl
              data-hero-item
              className="grid grid-cols-2 gap-[3px] border-[3px] border-ink bg-ink sm:grid-cols-2"
            >
              {facts.map((fact) => (
                <div key={fact.label} className="bg-paper px-3 py-3">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-mute">
                    {fact.label}
                  </dt>
                  <dd className="mt-1 font-display text-xl uppercase leading-none">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export function factCount(label: string, value: number | null): Fact {
  return { label, value: value === null ? "—" : formatCount(value) };
}
