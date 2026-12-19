import Link from "next/link";
import { ArrowUpRight, Github } from "lucide-react";

import { LogoMark } from "@/components/site/logo";
import { SITE } from "@/lib/site";

interface FooterProps {
  recordCount: number;
  upstreamTotal: number | null;
  capturedAt: string | null;
}

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function SiteFooter({ recordCount, upstreamTotal, capturedAt }: FooterProps) {
  const year = new Date().getFullYear();
  const syncDate = formatDate(capturedAt);

  return (
    <footer className="mt-24 border-t-[3px] border-ink bg-ink text-paper">
      <div className="shell py-14 sm:py-16">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <div className="flex items-center gap-3">
              <LogoMark />
              <div className="leading-none">
                <p className="font-display text-lg tracking-tight">PERSONA</p>
                <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-paper/50">
                  Template
                </p>
              </div>
            </div>
            <p className="mt-5 text-sm leading-relaxed text-paper/70">
              An independent index of CapCut templates and Alight Motion presets.
              Metadata is mirrored from the public template index, never invented.
            </p>
            <a
              href={SITE.repo}
              target="_blank"
              rel="noreferrer noopener"
              className="group mt-6 inline-flex items-center gap-2 border-b-[3px] border-yellow pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-yellow"
            >
              <Github className="h-4 w-4" strokeWidth={2.4} />
              Source on GitHub
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.6} />
            </a>
          </div>

          <FooterColumn
            title="Browse"
            links={[
              { href: "/", label: "Home" },
              { href: "/capcut", label: "CapCut" },
              { href: "/alight-motion", label: "Alight Motion" },
              { href: "/explore", label: "Full catalog" },
            ]}
          />
          <FooterColumn
            title="Catalog"
            links={[
              { href: "/explore?sort=slots-desc", label: "Most photo slots" },
              { href: "/explore?duration=60%2B", label: "Long templates" },
              { href: "/explore?ratio=1%3A1", label: "Square 1:1" },
              { href: "/search", label: "Search" },
            ]}
          />
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-paper/40">
              Data
            </p>
            <dl className="mt-4 space-y-3 font-mono text-[11px] uppercase tracking-[0.08em] text-paper/70">
              <div className="flex items-center justify-between gap-3 border-b border-paper/15 pb-2">
                <dt>In index</dt>
                <dd className="text-yellow">{recordCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-paper/15 pb-2">
                <dt>Upstream</dt>
                <dd>{upstreamTotal ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-paper/15 pb-2">
                <dt>Synced</dt>
                <dd>{syncDate ?? "—"}</dd>
              </div>
            </dl>
            <Link
              href="/admin"
              className="mt-6 inline-block font-mono text-[10px] uppercase tracking-[0.2em] text-paper/35 underline decoration-dotted underline-offset-4 hover:text-paper/70"
            >
              Admin desk
            </Link>
          </div>
        </div>

        <div className="mt-14 overflow-hidden">
          <p className="select-none font-display text-[13vw] uppercase leading-[0.8] tracking-[-0.04em] text-paper/[0.06]">
            Persona Template
          </p>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-paper/15 pt-6 font-mono text-[10px] uppercase tracking-[0.16em] text-paper/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {SITE.brand} — {SITE.developerLabel}
          </p>
          <p className="max-w-xl sm:text-right">
            Independent project. Not affiliated with CapCut, ByteDance or Alight
            Motion. Template credit belongs to the original creators.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-paper/40">
        {title}
      </p>
      <ul className="mt-4 space-y-2.5">
        {links.map((link) => (
          <li key={`${link.href}-${link.label}`}>
            <Link
              href={link.href}
              className="underline-link font-mono text-[11px] uppercase tracking-[0.12em] text-paper/75 hover:text-yellow"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
