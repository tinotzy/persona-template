"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Star } from "lucide-react";

import { cn } from "@/lib/cn";

interface TemplateControlsProps {
  id: string;
  featured: boolean;
  hidden: boolean;
  writable: boolean;
}

export function TemplateControls({ id, featured, hidden, writable }: TemplateControlsProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<null | "featured" | "hidden">(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (kind: "featured" | "hidden") => {
    if (!writable || busy) return;
    setBusy(kind);
    setError(null);
    try {
      const response = await fetch("/api/admin/overrides", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          kind === "featured" ? { toggleFeatured: id } : { toggleHidden: id },
        ),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { message?: string }
          | null;
        throw new Error(data?.message ?? "Perubahan nggak bisa disimpan.");
      }
      startTransition(() => router.refresh());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Perubahan nggak bisa disimpan.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => toggle("featured")}
          disabled={!writable || busy !== null}
          aria-pressed={featured}
          className={cn(
            "inline-flex items-center gap-1 rounded-xl border border-line px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors",
            featured ? "border-ink bg-paper-dim text-ink" : "bg-paper hover:bg-paper-dim",
            !writable && "cursor-not-allowed opacity-50",
          )}
          title={writable ? "Tandai sebagai pilihan editor" : "Penyimpanan nggak bisa ditulis"}
        >
          {busy === "featured" ? (
            <Loader2 className="h-3 w-3 animate-spin" strokeWidth={3} />
          ) : (
            <Star className="h-3 w-3" strokeWidth={3} fill={featured ? "currentColor" : "none"} />
          )}
          Pilih
        </button>
        <button
          type="button"
          onClick={() => toggle("hidden")}
          disabled={!writable || busy !== null}
          aria-pressed={hidden}
          className={cn(
            "inline-flex items-center gap-1 rounded-xl border border-line px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors",
            hidden ? "border-coral/60 bg-coral/30 text-ink" : "bg-paper hover:bg-paper-dim",
            !writable && "cursor-not-allowed opacity-50",
          )}
          title={writable ? "Ubah visibilitas" : "Penyimpanan nggak bisa ditulis"}
        >
          {busy === "hidden" ? (
            <Loader2 className="h-3 w-3 animate-spin" strokeWidth={3} />
          ) : hidden ? (
            <EyeOff className="h-3 w-3" strokeWidth={3} />
          ) : (
            <Eye className="h-3 w-3" strokeWidth={3} />
          )}
          {hidden ? "Disembunyikan" : "Tampil"}
        </button>
      </div>
      {error ? <p className="max-w-[220px] text-right text-[10px] text-coral-deep">{error}</p> : null}
    </div>
  );
}
