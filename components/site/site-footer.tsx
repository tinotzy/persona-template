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
    <footer className="mt-20 border-t border-line bg-paper text-ink">
      <div className="shell py-14 sm:py-16">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <div className="flex items-center gap-3">
              <LogoMark />
              <div className="leading-none">
                <p className="text-[16px] font-extrabold tracking-[-0.02em]">Persona</p>
                <p className="text-[10px] font-medium tracking-[0.16em] text-ink-mute">TEMPLATE</p>
              </div>
            </div>
            <p className="mt-5 text-[13px] leading-relaxed text-ink-mute">
              An independent index of CapCut templates and Alight Motion presets.
              Metadata is mirrored from the public template index, never invented.
            </p>
            <a
              href={SITE.repo}
              target="_blank"
              rel="noreferrer noopener"
              className="group mt-6 inline-flex items-center gap-2 text-[12px] font-semibold text-accent hover:text-accent-deep"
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
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
              Data
            </p>
            <dl className="mt-4 space-y-3 text-[12px] text-ink-mute text-ink-mute">
              <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
                <dt>In index</dt>
                <dd className="text-accent">{recordCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
                <dt>Upstream</dt>
                <dd>{upstreamTotal ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
                <dt>Synced</dt>
                <dd>{syncDate ?? "—"}</dd>
              </div>
            </dl>
            <Link
              href="/admin"
              className="mt-6 inline-block text-[11px] text-ink-mute text-ink-mute/80 underline decoration-dotted underline-offset-4 hover:text-ink-mute"
            >
              Admin desk
            </Link>
          </div>
        </div>

        <div className="mt-14 overflow-hidden">
          <p className="select-none text-[12vw] font-extrabold leading-[0.85] tracking-[-0.04em] text-ink/[0.045]">
            Persona Template
          </p>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6 text-[11px] text-ink-mute text-ink-mute sm:flex-row sm:items-center sm:justify-between">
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
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
        {title}
      </p>
      <ul className="mt-4 space-y-2.5">
        {links.map((link) => (
          <li key={`${link.href}-${link.label}`}>
            <Link
              href={link.href}
              className="underline-link text-[12px] font-medium text-ink-mute hover:text-accent"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
