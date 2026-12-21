import type { Metadata } from "next";
import { AlertTriangle, Terminal } from "lucide-react";

import { ImportForm } from "@/components/admin/import-form";
import { getDataset } from "@/lib/data/dataset";
import { storeDescription } from "@/lib/data/overrides";
import { formatCount } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Import catalog",
  robots: { index: false, follow: false },
};

export default async function AdminImportPage() {
  const [dataset, store] = await Promise.all([getDataset(), Promise.resolve(storeDescription())]);
  const writable = store.writable;

  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow text-ink-mute">Import</p>
        <h1 className="mt-2 text-display-sm">Feed the catalog</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-mute">
          Paste the output of <code className="font-mono">scrape.py</code> — a
          templates array, a details map, or a combined{" "}
          <code className="font-mono">{`{ templates, details }`}</code> document.
          Records are validated before anything is stored.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="rounded-xl border border-line bg-paper p-4 shadow-card lg:col-span-7">
          <ImportForm writable={writable} />
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-line bg-ink p-4 text-paper">
            <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-paper/60">
              <Terminal className="h-3.5 w-3.5" strokeWidth={2.8} />
              Scrape &amp; import
            </p>
            <pre className="mt-3 overflow-x-auto border-2 border-paper/30 p-3 font-mono text-[10px] leading-relaxed text-paper/80">
{`python3 scrape.py --out output
# → output/templates.json
# → output/details.json
# → output/templates.csv

# optional: import into /data/source
npm run import:scrape -- output`}
            </pre>
            <p className="mt-3 text-xs leading-relaxed text-paper/60">
              The importer accepts the raw scrape artefacts, normalises them and
              writes a snapshot that the site reads at build and request time.
            </p>
          </div>

          <div className="rounded-xl border border-line bg-paper p-4 shadow-card">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
              Active dataset
            </p>
            <dl className="mt-3 space-y-1.5 font-mono text-[10px] uppercase tracking-[0.08em]">
              <div className="flex justify-between gap-3 border-b border-ink/15 pb-1.5">
                <dt className="text-ink-mute">Mode</dt>
                <dd>{dataset.meta.mode}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-ink/15 pb-1.5">
                <dt className="text-ink-mute">Records</dt>
                <dd>{formatCount(dataset.meta.recordCount)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-ink/15 pb-1.5">
                <dt className="text-ink-mute">Detail payloads</dt>
                <dd>{formatCount(dataset.meta.detailCount)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-mute">Store</dt>
                <dd>{store.kind}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-line bg-yellow p-4">
            <p className="flex items-start gap-2 text-xs leading-relaxed">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} />
              Imports replace the active dataset for the whole site. Keep the raw
              JSON in version control if you need a rollback path.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
