"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileJson, Loader2, RotateCcw, Upload } from "lucide-react";

interface ImportResult {
  ok: boolean;
  message: string;
  warnings: string[];
}

export function ImportForm({ writable }: { writable: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [payload, setPayload] = useState("");
  const [busy, setBusy] = useState<null | "import" | "reset">(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const readFile = async (file: File) => {
    try {
      const text = await file.text();
      setPayload(text);
      setResult(null);
    } catch {
      setResult({ ok: false, message: "File itu nggak bisa dibaca.", warnings: [] });
    }
  };

  const submit = async () => {
    if (!writable || busy) return;
    setResult(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      setResult({
        ok: false,
        message:
          "Itu bukan JSON yang valid. Tempel isi persis dari templates.json, details.json, atau gabungan keduanya plus editor.json.",
        warnings: [],
      });
      return;
    }

    setBusy("import");
    try {
      const response = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = (await response.json().catch(() => null)) as
        | {
            message?: string;
            errors?: string[];
            warnings?: string[];
            imported?: { templates: number; details: number; proofs?: number };
          }
        | null;

      if (!response.ok) {
        setResult({
          ok: false,
          message: data?.message ?? "Impor ditolak.",
          warnings: data?.warnings ?? [],
        });
        return;
      }

      setResult({
        ok: true,
        message: `${data?.imported?.templates ?? 0} template dan ${data?.imported?.details ?? 0} record detail berhasil diimpor${data?.imported?.proofs ? `, plus timing per slot untuk ${data.imported.proofs} record` : ""}. Katalognya sudah aktif.`,
        warnings: data?.warnings ?? [],
      });
      router.refresh();
    } catch {
      setResult({ ok: false, message: "Permintaan impor gagal terkirim.", warnings: [] });
    } finally {
      setBusy(null);
    }
  };

  const reset = async () => {
    if (!writable || busy) return;
    if (!window.confirm("Hapus dataset hasil impor dan semua override pilihan/disembunyikan?")) {
      return;
    }
    setBusy("reset");
    setResult(null);
    try {
      const response = await fetch("/api/admin/reset", { method: "POST" });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { message?: string } | null;
        setResult({ ok: false, message: data?.message ?? "Reset gagal.", warnings: [] });
        return;
      }
      setResult({
        ok: true,
        message: "Override dibersihkan. Snapshot bawaan aktif lagi.",
        warnings: [],
      });
      router.refresh();
    } catch {
      setResult({ ok: false, message: "Permintaan reset gagal terkirim.", warnings: [] });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void readFile(file);
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={!writable}
          className="btn btn-paper h-10"
        >
          <FileJson className="h-4 w-4" strokeWidth={2.8} />
          Muat file JSON
        </button>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ink-mute">
          {payload.length > 0
            ? `${new Intl.NumberFormat("en-US").format(payload.length)} karakter siap`
            : "templates.json · details.json · gabungan (+ editor.json)"}
        </span>
      </div>

      <label className="block">
        <span className="eyebrow mb-2 block text-ink-mute">Isi payload</span>
        <textarea
          value={payload}
          onChange={(event) => setPayload(event.target.value)}
          spellCheck={false}
          placeholder={'[{"id":"166","title":"JJ AM 3 FOTO KECE","app":"capcut","ratio":"9:16", ...}]'}
          className="h-64 w-full resize-y rounded-xl border border-line bg-paper p-3 font-mono text-[11px] leading-relaxed focus:outline-none focus-visible:shadow-card"
          disabled={!writable}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={!writable || busy !== null || payload.trim().length === 0}
          className="btn btn-accent"
        >
          {busy === "import" ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
          ) : (
            <Upload className="h-4 w-4" strokeWidth={2.8} />
          )}
          {busy === "import" ? "Mengimpor" : "Validasi & impor"}
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={!writable || busy !== null}
          className="btn btn-paper"
        >
          {busy === "reset" ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
          ) : (
            <RotateCcw className="h-4 w-4" strokeWidth={2.8} />
          )}
          Reset ke snapshot
        </button>
      </div>

      {!writable ? (
        <p className="flex items-start gap-2 rounded-xl border border-line bg-coral/40 p-3 text-xs leading-relaxed">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} />
          Deployment ini nggak punya penyimpanan yang bisa ditulis, jadi impor dan
          override dimatikan. Setel <code className="font-mono">BLOB_READ_WRITE_TOKEN</code> di
          project Vercel buat mengaktifkannya.
        </p>
      ) : null}

      {result ? (
        <div
          className={`border border-line p-3 text-sm leading-relaxed ${
            result.ok ? "bg-green/40" : "bg-coral/40"
          }`}
        >
          <p className="flex items-start gap-2">
            {result.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} />
            )}
            {result.message}
          </p>
          {result.warnings.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-6 font-mono text-[10px] uppercase tracking-[0.08em]">
              {result.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
