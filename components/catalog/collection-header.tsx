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
    <header className={cn("relative overflow-hidden border-b border-line", ACCENTS[accent])}>
      <div
        className="pointer-events-none absolute inset-0 grid-dots-soft opacity-10"
        aria-hidden="true"
      />
      <div className="shell relative py-10 sm:py-12">
        <nav aria-label="Navigasi halaman" className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="text-[12px] font-medium text-ink-mute hover:text-ink"
          >
            Beranda
          </Link>
          {breadcrumb.map((crumb) => (
            <span key={crumb.href} className="flex items-center gap-2">
              <span aria-hidden="true" className="text-[11px] text-ink-mute/50">
                /
              </span>
              <Link
                href={crumb.href}
                className="text-[12px] font-medium text-ink-mute hover:text-ink"
              >
                {crumb.label}
              </Link>
            </span>
          ))}
          <span aria-hidden="true" className="text-[11px] text-ink-mute/50">
            /
          </span>
          <span className="text-[12px] font-semibold text-ink">{eyebrow}</span>
        </nav>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-end">
          <div>
            <h1 data-hero-item className="text-display-lg">
              {title}
            </h1>
            <p data-hero-item className="mt-4 max-w-xl text-[14px] leading-relaxed text-ink-soft sm:text-[15px]">
              {description}
            </p>
          </div>

          {facts.length > 0 ? (
            <dl
              data-hero-item
              className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line"
            >
              {facts.map((fact) => (
                <div key={fact.label} className="bg-paper px-4 py-3">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
                    {fact.label}
                  </dt>
                  <dd className="mt-1 text-[20px] font-extrabold leading-none tabular-nums">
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
