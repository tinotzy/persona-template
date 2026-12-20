import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowUpRight,
  Clock,
  Crop,
  ExternalLink,
  Images,
  Music2,
  Play,
  UserRound,
} from "lucide-react";

import { SectionHeading } from "@/components/ui/section-heading";
import { CopyLink } from "@/components/ui/copy-link";
import { DetailMedia } from "@/components/templates/detail-media";
import { TemplateEditor } from "@/components/templates/template-editor";
import { AppTag, TemplateCard } from "@/components/templates/template-card";
import { getDataset, getRelatedTemplates, getTemplateById } from "@/lib/data/dataset";
import { jsonLdScript } from "@/lib/json-ld";
import { describeTemplate } from "@/lib/data/query";
import {
  formatDimensions,
  formatDuration,
  formatSeconds,
  handleOf,
  initialsOf,
} from "@/lib/format";
import { APP_META, SITE, absoluteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const template = await getTemplateById(id);

  if (!template) {
    return {
      title: "Template not found",
      robots: { index: false, follow: false },
    };
  }

  const title = `${template.title} — ${template.appLabel}`;
  const description = `${describeTemplate(template)} Template #${template.id} on ${SITE.brand}.`;

  return {
    title,
    description,
    alternates: { canonical: `/t/${template.id}` },
    openGraph: {
      type: "article",
      title,
      description,
      url: `/t/${template.id}`,
      images: [{ url: template.coverUrl, alt: `${template.title} cover` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [template.coverUrl],
    },
  };
}

export default async function TemplateDetailPage({ params }: PageProps) {
  const { id } = await params;
  const template = await getTemplateById(id);
  if (!template) notFound();

  const [related, dataset] = await Promise.all([
    getRelatedTemplates(template, 4),
    getDataset(),
  ]);

  const duration = formatDuration(template.durationS);
  const dimensions = formatDimensions(template.width, template.height);
  const handle = handleOf(template.creatorHandle);
  const appHref = template.app === "other" ? "/explore" : APP_META[template.app].href;
  const appName = template.app === "other" ? "the catalog" : APP_META[template.app].name;

  const specs: { label: string; value: string | null; mono?: boolean }[] = [
    { label: "Template ID", value: template.id, mono: true },
    { label: "Application", value: template.appLabel },
    { label: "Aspect ratio", value: template.ratio },
    { label: "Dimensions", value: dimensions },
    {
      label: "Duration",
      value:
        duration === null
          ? null
          : `${duration}${formatSeconds(template.durationS) ? ` · ${formatSeconds(template.durationS)}` : ""}`,
    },
    {
      label: "Photo slots",
      value:
        template.slots === null
          ? null
          : `${template.slots} ${template.slots === 1 ? "slot" : "slots"}`,
    },
    { label: "Tier", value: template.tier },
    { label: "Package", value: template.packageId, mono: true },
    {
      label: "MP4 preview",
      value: template.previewUrl ? "Published" : "Not published",
    },
  ];

  const variants = template.variants.filter((variant) => variant.id !== template.id);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: template.title,
    identifier: template.id,
    url: absoluteUrl(`/t/${template.id}`),
    image: template.coverUrl,
    ...(template.ratio ? { aspectRatio: template.ratio } : {}),
    ...(template.durationS !== null
      ? { duration: `PT${Math.max(1, Math.round(template.durationS))}S` }
      : {}),
    ...(handle || template.creatorName
      ? {
          creator: {
            "@type": "Person",
            name: template.creatorName ?? handle ?? "Unknown",
            ...(handle && template.creatorHandle
              ? { identifier: template.creatorHandle }
              : {}),
          },
        }
      : {}),
    isPartOf: { "@type": "WebSite", name: SITE.brand, url: absoluteUrl("/") },
  };

  return (
    <article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />

      {/* --------------------------------------------------------------- head */}
      <header className="border-b-[3px] border-ink bg-paper">
        <div className="shell py-7">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-mute hover:text-ink"
            >
              Home
            </Link>
            <span aria-hidden="true" className="text-ink/30">
              /
            </span>
            <Link
              href="/explore"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-mute hover:text-ink"
            >
              Catalog
            </Link>
            <span aria-hidden="true" className="text-ink/30">
              /
            </span>
            <Link
              href={appHref}
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-mute hover:text-ink"
            >
              {template.appLabel}
            </Link>
            <span aria-hidden="true" className="text-ink/30">
              /
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
              #{template.id}
            </span>
          </nav>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <AppTag app={template.app} />
            <span className="tag bg-paper-deep">#{template.id}</span>
            {template.featured ? <span className="tag bg-yellow">Editor’s pick</span> : null}
            {template.tier ? <span className="tag bg-green">{template.tier}</span> : null}
            {template.variants.length > 1 ? (
              <span className="tag bg-blue">{template.variants.length} ratios</span>
            ) : null}
          </div>

          <h1 className="mt-4 max-w-4xl text-display-md">{template.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-mute sm:text-base">
            {describeTemplate(template)}
          </p>
        </div>
      </header>

      <div className="shell mt-8 grid gap-6 lg:grid-cols-12">
        {/* ------------------------------------------------------------ media */}
        <div className="lg:col-span-7">
          <div id="media">
            <DetailMedia
              coverUrl={template.coverUrl}
              previewUrl={template.previewUrl}
              title={template.title}
              appLabel={template.appLabel}
              ratio={template.ratio}
              pageUrl={template.pageUrl}
              templateId={template.id}
              slots={template.slots}
              durationS={template.durationS}
            />
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {/* creator */}
            <section className="rounded-xl border border-line bg-paper p-4 shadow-card">
              <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
                <UserRound className="h-3.5 w-3.5" strokeWidth={2.8} />
                Creator
              </h2>
              {handle || template.creatorName ? (
                <div className="mt-3 flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-blue font-display text-sm"
                  >
                    {initialsOf(template.creatorHandle ?? template.creatorName)}
                  </span>
                  <div className="min-w-0">
                    {template.creatorName ? (
                      <p className="truncate font-sans text-sm font-semibold">
                        {template.creatorName}
                      </p>
                    ) : null}
                    {handle ? (
                      <p className="truncate font-mono text-[11px] text-ink-mute">{handle}</p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-ink-mute">
                  No creator credit was published for this record.
                </p>
              )}
              {handle && template.creatorHandle ? (
                <a
                  href={`https://www.tiktok.com/@${encodeURIComponent(template.creatorHandle)}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] underline decoration-2 underline-offset-4 hover:text-coral-deep"
                >
                  Open TikTok profile
                  <ArrowUpRight className="h-3 w-3" strokeWidth={3} />
                </a>
              ) : null}
            </section>

            {/* songs */}
            <section className="rounded-xl border border-line bg-paper p-4 shadow-card">
              <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
                <Music2 className="h-3.5 w-3.5" strokeWidth={2.8} />
                Song credit
              </h2>
              {template.songs.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {template.songs.map((song) => (
                    <li key={song} className="tag bg-yellow">
                      {song}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-ink-mute">
                  No song metadata was recorded upstream for this template.
                </p>
              )}
            </section>
          </div>

          {variants.length > 0 ? (
            <section className="mt-5 rounded-xl border border-line bg-paper shadow-card">
              <div className="flex items-center justify-between gap-2 border-b-[3px] border-ink bg-blue px-4 py-2.5">
                <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">
                  More in this package
                </h2>
                <span className="tag bg-paper">{template.packageId ? `Package ${template.packageId}` : "Package"}</span>
              </div>
              <ul className="divide-y-2 divide-ink/15">
                {variants.map((variant) => {
                  const local = dataset.byId.get(variant.id);
                  const href = local ? `/t/${variant.id}` : template.pageUrl;
                  return (
                    <li key={variant.id}>
                      <Link
                        href={href}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-paper-dim"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-sans text-[13px] font-semibold">
                            {variant.title}
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-mute">
                            {variant.ratio ?? "ratio n/a"} · #{variant.id}
                            {local ? "" : " · source page"}
                          </span>
                        </span>
                        <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.8} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>

        {/* ----------------------------------------------------------- aside */}
        <aside className="lg:col-span-5">
          <div className="space-y-4 lg:sticky lg:top-[88px]">
            <div className="rounded-xl border border-line bg-ink p-4 text-paper shadow-card">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-paper/60">
                Actions
              </p>
              <a
                href={template.pageUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="btn btn-accent mt-3 w-full"
              >
                Open original template
                <ExternalLink className="h-4 w-4" strokeWidth={2.8} />
              </a>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <a href="#media" className="btn btn-paper w-full">
                  <Play className="h-3.5 w-3.5" strokeWidth={3} />
                  Preview
                </a>
                <CopyLink url={absoluteUrl(`/t/${template.id}`)} label="Copy link" />
              </div>
              <a href="#workbench" className="btn btn-blue mt-2 w-full">
                <Images className="h-3.5 w-3.5" strokeWidth={3} />
                Make it yours
              </a>
              <p className="mt-3 text-xs leading-relaxed text-paper/60">
                Persona Template indexes this record; the template itself lives on
                the original source page.
              </p>
            </div>

            <div className="rounded-xl border border-line bg-paper shadow-card">
              <div className="flex items-center justify-between border-b-[3px] border-ink bg-yellow px-4 py-2.5">
                <h2 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                  Spec sheet
                </h2>
                <Clock className="h-3.5 w-3.5" strokeWidth={2.8} />
              </div>
              <dl className="divide-y-2 divide-ink/10">
                {specs.map((spec) => (
                  <div
                    key={spec.label}
                    className="flex items-start justify-between gap-4 px-4 py-2.5"
                  >
                    <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
                      {spec.label}
                    </dt>
                    <dd
                      className={
                        spec.value === null
                          ? "font-mono text-[11px] uppercase tracking-[0.08em] text-ink-mute/70"
                          : `text-right font-mono text-[11px] font-bold uppercase tracking-[0.06em] ${spec.mono ? "text-ink" : ""}`
                      }
                    >
                      {spec.value ?? "Not published"}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="flex items-center justify-between gap-2 border-t-[3px] border-ink px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
                  <Images className="h-3.5 w-3.5" strokeWidth={2.8} />
                  {template.slots === null ? "Slots unknown" : `${template.slots} slots`}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
                  <Crop className="h-3.5 w-3.5" strokeWidth={2.8} />
                  {template.ratio ?? "ratio n/a"}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-paper-dim p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
                Record provenance
              </p>
              <ul className="mt-2.5 space-y-1.5 font-mono text-[10px] uppercase leading-relaxed tracking-[0.08em] text-ink-mute">
                <li>
                  Source host:{" "}
                  <span className="text-ink">{new URL(dataset.meta.upstream).host}</span>
                </li>
                <li>
                  Detail payload:{" "}
                  <span className="text-ink">
                    {template.detailSynced ? "merged" : "catalog only"}
                  </span>
                </li>
                <li>
                  Snapshot:{" "}
                  <span className="text-ink">
                    {dataset.meta.capturedAt
                      ? new Date(dataset.meta.capturedAt).toISOString().slice(0, 10)
                      : "live"}
                  </span>
                </li>
                <li>
                  Mode: <span className="text-ink">{dataset.meta.mode}</span>
                </li>
              </ul>
              <Link
                href={appHref}
                className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] underline decoration-2 underline-offset-4 hover:text-coral-deep"
              >
                More from {appName}
                <ArrowUpRight className="h-3 w-3" strokeWidth={3} />
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* ------------------------------------------------------------------ editor */}
      <section id="workbench" className="shell mt-16 scroll-mt-24">
        <SectionHeading
          index="✦"
          title="Make it yours"
          description={
            template.slots === null
              ? `This record does not publish a slot count. Drop your photos to build up to 12 frames at ${template.ratio ?? "the source ratio"}, preview the pacing and export a clip — all in your browser.`
              : `Drop your photos into the ${template.slots} published slots, play the pacing at ${template.ratio ?? "the source ratio"} and export a clip. Rendering happens on your device, not ours.`
          }
        />
        <div className="mt-6">
          <TemplateEditor
            templateId={template.id}
            slotCount={template.slots}
            ratio={template.ratio}
            width={template.width}
            height={template.height}
            durationS={template.durationS}
            appLabel={appName}
            sourceEditorUrl={template.pageUrl}
          />
        </div>
      </section>

      {/* ---------------------------------------------------------------- related */}
      {related.length > 0 ? (
        <section className="shell mt-16">
          <SectionHeading
            index="✦"
            title="Related templates"
            description={
              template.relatedIds.length > 0
                ? "Relations published alongside this template, resolved inside the current catalog."
                : "No published relations for this record, so these are the closest comparable templates by app and ratio."
            }
          />
          <div data-stagger className="mt-6 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {related.map((item) => (
              <TemplateCard key={item.id} template={item} />
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}
