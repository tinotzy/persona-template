import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Database,
  HardDrive,
  Layers,
  Radio,
  Star,
} from "lucide-react";

import { RefreshButton } from "@/components/admin/refresh-button";
import { getCatalogStats, getDataset } from "@/lib/data/dataset";
import { storeDescription } from "@/lib/data/overrides";
import { formatCount, formatDuration } from "@/lib/format";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin overview",
  robots: { index: false, follow: false },
};

export default async function AdminOverviewPage() {
  const [dataset, stats] = await Promise.all([getDataset(), getCatalogStats()]);
  const store = storeDescription();
  const featured = dataset.templates.filter((template) => template.featured);

  const maxRatio = stats.ratios[0]?.count ?? 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-ink-mute">Overview</p>
          <h1 className="mt-2 text-display-sm">Catalog control</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-mute">
            Every number on this page is counted from the records currently loaded
            in the catalog. Nothing is simulated.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="tag bg-ink text-paper">Mode · {dataset.meta.mode}</span>
          <span className="tag bg-green">Store · {store.kind}</span>
          {dataset.meta.degraded ? <span className="tag bg-coral">Degraded</span> : null}
        </div>
      </header>

      {dataset.meta.notice ? (
        <p className="rounded-xl border border-line bg-yellow px-4 py-3 text-sm">
          {dataset.meta.notice}
        </p>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Records visible" value={formatCount(stats.total)} icon={<Layers className="h-3.5 w-3.5" />} />
        <Stat label="CapCut" value={formatCount(stats.capcut)} accent="bg-blue" />
        <Stat label="Alight Motion" value={formatCount(stats.alightMotion)} accent="bg-coral" />
        <Stat label="Editor's picks" value={formatCount(stats.featured)} accent="bg-yellow" icon={<Star className="h-3.5 w-3.5" />} />
        <Stat label="With MP4 preview" value={formatCount(stats.withPreview)} />
        <Stat label="With creator credit" value={formatCount(stats.withCreator)} />
        <Stat label="Detail payloads" value={formatCount(dataset.meta.detailCount)} />
        <Stat label="Hidden from catalog" value={formatCount(dataset.meta.hiddenCount)} />
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="rounded-xl border border-line bg-paper shadow-card lg:col-span-7">
          <div className="flex items-center justify-between border-b-[3px] border-ink bg-paper px-4 py-2.5">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">
              Aspect ratio distribution
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
              {stats.ratios.length} values
            </span>
          </div>
          <div className="space-y-2.5 p-4">
            {stats.ratios.slice(0, 8).map((ratio) => (
              <div key={ratio.value} className="flex items-center gap-3">
                <span className="w-20 shrink-0 font-mono text-[10px] uppercase tracking-[0.1em]">
                  {ratio.value}
                </span>
                <span className="h-4 flex-1 rounded-xl border border-line bg-paper-dim">
                  <span
                    className="block h-full bg-ink"
                    style={{ width: `${Math.max(4, (ratio.count / maxRatio) * 100)}%` }}
                  />
                </span>
                <span className="w-9 shrink-0 text-right font-mono text-[10px] text-ink-mute">
                  {ratio.count}
                </span>
              </div>
            ))}
            {stats.ratios.length === 0 ? (
              <p className="text-sm text-ink-mute">No ratio metadata in the current records.</p>
            ) : null}
          </div>
          <div className="grid grid-cols-2 divide-x divide-line border-t-[3px] border-ink">
            <div className="p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">
                Slot spread
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[10px] uppercase tracking-[0.08em]">
                {stats.slots.slice(0, 5).map((slot) => (
                  <li key={slot.value} className="flex justify-between gap-2">
                    <span>{slot.value === "unknown" ? "unknown" : `${slot.value} slots`}</span>
                    <span className="text-ink-mute">{slot.count}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">
                Runtime spread
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[10px] uppercase tracking-[0.08em]">
                {stats.durations.slice(0, 5).map((duration) => (
                  <li key={duration.value} className="flex justify-between gap-2">
                    <span>{duration.value}</span>
                    <span className="text-ink-mute">{duration.count}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-mute">
                Average run {stats.avgDuration ? formatDuration(stats.avgDuration) : "—"}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-line bg-paper shadow-card">
            <div className="flex items-center justify-between border-b-[3px] border-ink bg-ink px-4 py-2.5 text-paper">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">Data source</h2>
              <Radio className="h-3.5 w-3.5" strokeWidth={2.8} />
            </div>
            <dl className="divide-y-2 divide-ink/10 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em]">
              <Row label="Configured" value={dataset.meta.configuredMode} />
              <Row label="Active" value={dataset.meta.mode} />
              <Row label="Upstream" value={new URL(dataset.meta.upstream).host} />
              <Row label="Captured" value={dataset.meta.capturedAt?.slice(0, 19).replace("T", " ") ?? "—"} />
              <Row label="Upstream total" value={dataset.meta.upstreamTotal ? String(dataset.meta.upstreamTotal) : "—"} />
              <Row label="Bundled records" value={String(dataset.meta.bundledCount)} />
            </dl>
          </div>

          <div className="rounded-xl border border-line bg-paper shadow-card">
            <div className="flex items-center justify-between border-b-[3px] border-ink bg-blue px-4 py-2.5">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">Override store</h2>
              <HardDrive className="h-3.5 w-3.5" strokeWidth={2.8} />
            </div>
            <div className="p-4">
              <p className="text-sm leading-relaxed text-ink-mute">{store.detail}</p>
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em]">
                Writable: {store.writable ? "yes" : "no"} · updated{" "}
                {dataset.overrides.updatedAt?.slice(0, 19).replace("T", " ") ?? "never"}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-paper p-4 shadow-card">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
              Quick actions
            </p>
            <div className="mt-3 flex flex-wrap items-start gap-2">
              <RefreshButton />
              <Link href="/admin/templates" className="btn btn-paper">
                Manage templates
              </Link>
              <Link href="/admin/import" className="btn btn-accent">
                Import catalog
              </Link>
              <a
                href={SITE.repo}
                target="_blank"
                rel="noreferrer noopener"
                className="btn btn-ghost"
              >
                <Database className="h-3.5 w-3.5" strokeWidth={2.8} />
                Repo
              </a>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-line bg-paper shadow-card">
        <div className="flex items-center justify-between border-b-[3px] border-ink bg-yellow px-4 py-2.5">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">
            Current editor&apos;s picks
          </h2>
          <span className="font-mono text-[10px] uppercase">{featured.length}</span>
        </div>
        {featured.length === 0 ? (
          <p className="p-4 text-sm text-ink-mute">
            No picks selected. Star records in the template manager to feature them.
          </p>
        ) : (
          <ul className="divide-y-2 divide-ink/10">
            {featured.map((template) => (
              <li key={template.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <Link href={`/t/${template.id}`} className="min-w-0 group">
                  <span className="block truncate font-sans text-[13px] font-semibold group-hover:underline">
                    {template.title}
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-mute">
                    #{template.id} · {template.appLabel} · {template.ratio ?? "ratio n/a"}
                  </span>
                </Link>
                <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.8} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  accent = "bg-paper",
  icon,
}: {
  label: string;
  value: string;
  accent?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border border-line ${accent} p-4 shadow-card`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">{label}</p>
        {icon}
      </div>
      <p className="mt-2 font-display text-2xl leading-none">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-ink-mute">{label}</dt>
      <dd className="truncate font-bold">{value}</dd>
    </div>
  );
}
