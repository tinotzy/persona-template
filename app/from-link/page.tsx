import type { Metadata } from "next";
import { CircleAlert, FileVideo, Layers, Link2 } from "lucide-react";

import { CollectionHeader } from "@/components/catalog/collection-header";
import { LinkImporter } from "@/components/link/link-importer";

export const metadata: Metadata = {
  title: "Build from a link",
  description:
    "Paste a CapCut, Alight Motion, TikTok or YouTube link and Persona Template reads the public page metadata, drafts a record and opens the workbench so you can drop your own photos in.",
  alternates: { canonical: "/from-link" },
};

const STEPS = [
  {
    icon: Link2,
    title: "Paste the link",
    body: "CapCut share links, Alight Motion preset links, or a TikTok / YouTube video whose caption mentions a template.",
  },
  {
    icon: FileVideo,
    title: "We read what is public",
    body: "Title, cover, preview MP4, duration and dimensions when the page publishes them. Anything missing is left empty, not guessed.",
  },
  {
    icon: Layers,
    title: "Finish it in the workbench",
    body: "Set the slot count and runtime, drop your photos, pick a preset from our render engine and export the clip on your device.",
  },
];

export default function FromLinkPage() {
  return (
    <>
      <CollectionHeader
        eyebrow="Build from a link"
        title="Turn any template link into a draft"
        description="Paste a CapCut or Alight Motion link — or a TikTok / YouTube video that mentions one — and Persona Template drafts a record from the page's public metadata, then drops you into the same workbench the catalog uses."
        accent="blue"
        facts={[
          { label: "Sources", value: "CapCut · AM · TikTok · YT" },
          { label: "Reads", value: "OG · JSON-LD · oEmbed" },
          { label: "Never", value: "Invented motion data" },
          { label: "Export", value: "On device" },
        ]}
      />

      <div className="shell mt-8 grid gap-6 pb-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <LinkImporter />
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-line bg-paper shadow-card">
            <div className="border-b-[3px] border-ink bg-yellow px-3 py-2">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                How it works
              </p>
            </div>
            <ol className="divide-y divide-line">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-2.5 px-3 py-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl border border-line bg-paper-dim font-mono text-[10px] font-bold">
                    {index + 1}
                  </span>
                  <div>
                    <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em]">
                      <step.icon className="h-3.5 w-3.5" strokeWidth={2.8} />
                      {step.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink/75">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl border border-line bg-coral px-3 py-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
              <CircleAlert className="h-3.5 w-3.5" strokeWidth={2.8} />
              Where this stops
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink/85">
              A link gives us metadata, not the project file. The template&apos;s own keyframes and
              transitions are not published by CapCut or Alight Motion, so the exported clip uses
              Persona&apos;s render engine presets at your chosen slots, ratio and runtime. The
              source link stays one click away if you need the real render.
            </p>
          </div>

          <div className="rounded-xl border border-line bg-paper px-3 py-2.5">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em]">
              Privacy
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-ink/75">
              The server fetches only the public page you paste — no cookies, no private addresses,
              standard ports only. Your photos never leave the browser.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
