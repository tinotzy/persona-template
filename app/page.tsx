import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Database, Github } from "lucide-react";

import { AppPanel } from "@/components/home/app-panel";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { SpotlightBand } from "@/components/home/spotlight-band";
import { TitleTicker } from "@/components/home/title-ticker";
import { FeaturedCard } from "@/components/templates/featured-card";
import { TemplateCard } from "@/components/templates/template-card";
import { ActionLink } from "@/components/ui/action-link";
import { SectionHeading } from "@/components/ui/section-heading";
import {
  getCatalog,
  getCatalogStats,
  getDataset,
  getEditorialConfig,
  getFeaturedTemplates,
} from "@/lib/data/dataset";
import { formatCount } from "@/lib/format";
import { jsonLdScript } from "@/lib/json-ld";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: `${SITE.brand} — CapCut Templates & Alight Motion Presets`,
  description: SITE.description,
  alternates: { canonical: "/" },
};

export const revalidate = 300;

export default async function HomePage() {
  const [dataset, stats, catalog, featured, editorial] = await Promise.all([
    getDataset(),
    getCatalogStats(),
    getCatalog(),
    getFeaturedTemplates(),
    getEditorialConfig(),
  ]);

  const hero =
    (editorial.heroTemplateId ? dataset.byId.get(editorial.heroTemplateId) : undefined) ??
    featured[0] ??
    catalog[0] ??
    null;

  const picks = (featured.length > 0 ? featured : catalog).slice(0, 5);
  const lead = picks[0] ?? null;
  const supporting = picks.slice(1, 5);

  const fresh = [...catalog.filter((item) => !item.relationOnly && !item.featured).slice(-8)].reverse();

  const spotlight =
    picks.find((item) => item.id !== lead?.id && item.app === "alight-motion") ??
    picks[1] ??
    null;

  const capcutSamples = catalog.filter((item) => item.app === "capcut").slice(0, 3);
  const alightSamples = catalog.filter((item) => item.app === "alight-motion").slice(0, 3);

  const tickerTitles = Array.from(
    new Set([...picks.map((item) => item.title), ...fresh.slice(0, 4).map((item) => item.title)]),
  ).slice(0, 10);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.brand,
    alternateName: SITE.name,
    url: "/",
    description: SITE.description,
    author: { "@type": "Person", name: SITE.developer },
    potentialAction: {
      "@type": "SearchAction",
      target: "/explore?q={search_term_string}",
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />

      <Hero
        hero={hero}
        capcutCount={stats.capcut}
        alightCount={stats.alightMotion}
        recordCount={stats.total}
        upstreamTotal={dataset.meta.upstreamTotal}
      />

      <TitleTicker titles={tickerTitles} label="Editor's picks in the index" />

      {/* ------------------------------------------------------------- picks */}
      <section id="picks" className="shell mt-16 scroll-mt-24 sm:mt-20">
        <SectionHeading
          index="01"
          title="Editor’s picks"
          description="A short list the desk actually opens. Every card below is a real record from the published index — preview it, check the slots, then open the source."
          href="/explore"
          hrefLabel="Whole catalog"
        />

        <div className="mt-6 grid gap-5 lg:grid-cols-12">
          {lead ? (
            <div className="flex lg:col-span-7">
              <FeaturedCard template={lead} className="w-full" />
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:col-span-5">
            {supporting.map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-[3px] border-ink bg-yellow p-5 shadow-hard-sm sm:grid-cols-[1fr_auto] sm:items-center">
          <p className="max-w-2xl font-display text-lg uppercase leading-tight sm:text-xl">
            {formatCount(stats.total)} records indexed. Nothing invented — every field
            traces back to the source.
          </p>
          <div className="flex flex-wrap gap-3">
            <ActionLink href="/explore?sort=slots-desc" variant="paper">
              Most photo slots
            </ActionLink>
            <ActionLink href="/explore?ratio=1%3A1" variant="primary">
              1:1 projects
              <ArrowUpRight className="h-4 w-4" strokeWidth={3} />
            </ActionLink>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- fresh */}
      <section className="shell mt-20">
        <SectionHeading
          index="02"
          title="Fresh in the index"
          description="The most recent records captured in the current snapshot, in upstream order. The source publishes no publish dates, so this is a capture window — not a “trending” ranking."
          href="/explore"
          hrefLabel="Open catalog"
        />
        <div
          data-stagger
          className="mt-6 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
        >
          {fresh.map((template, index) => (
            <TemplateCard key={template.id} template={template} priority={index < 2} />
          ))}
        </div>
      </section>

      {/* --------------------------------------------------------- spotlight */}
      {spotlight ? (
        <SpotlightBand
          template={spotlight}
          note={editorial.spotlightNote}
          updatedAt={editorial.updatedAt}
        />
      ) : null}

      {/* ------------------------------------------------------- collections */}
      <section className="shell mt-20">
        <SectionHeading
          index="03"
          title="Pick your application"
          description="Two ecosystems, two workflows. Both collections share the same metadata model, so filters and previews behave identically."
        />
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <AppPanel app="capcut" count={stats.capcut} samples={capcutSamples} />
          <AppPanel app="alight-motion" count={stats.alightMotion} samples={alightSamples} />
        </div>
      </section>

      <HowItWorks />

      {/* ---------------------------------------------------------- provenance */}
      <section className="shell mt-20">
        <div className="border-[3px] border-ink bg-paper shadow-hard">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-ink bg-ink px-5 py-3 text-paper">
            <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
              <Database className="h-3.5 w-3.5" strokeWidth={2.8} />
              Data provenance
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-paper/60">
              Mode: {dataset.meta.mode}
            </p>
          </div>
          <div className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Provenance label="Records indexed" value={formatCount(stats.total)} />
            <Provenance
              label="Upstream catalog"
              value={dataset.meta.upstreamTotal === null ? "—" : formatCount(dataset.meta.upstreamTotal)}
            />
            <Provenance
              label="Detail records"
              value={`${dataset.meta.detailCount} synced`}
            />
            <Provenance
              label="Snapshot"
              value={
                dataset.meta.capturedAt
                  ? new Date(dataset.meta.capturedAt).toISOString().slice(0, 10)
                  : "—"
              }
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-[3px] border-ink px-5 py-4">
            <p className="max-w-xl text-sm leading-relaxed text-ink-mute">
              Covers, previews and source links point at the original template
              index. {dataset.meta.notice ?? "Snapshot data was captured directly from the public API."}
            </p>
            <Link
              href={SITE.repo}
              target="_blank"
              rel="noreferrer noopener"
              className="btn btn-paper"
            >
              <Github className="h-4 w-4" strokeWidth={2.6} />
              How the data works
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Provenance({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l-[3px] border-ink pl-3">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-mute">{label}</p>
      <p className="mt-1 font-display text-2xl uppercase leading-none">{value}</p>
    </div>
  );
}
