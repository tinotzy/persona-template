"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";

export function RefreshButton() {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const refresh = async () => {
    setStatus("loading");
    setMessage(null);
    try {
      const response = await fetch("/api/admin/refresh", { method: "POST" });
      const data = (await response.json().catch(() => null)) as
        | { records?: number; mode?: string; message?: string }
        | null;
      if (!response.ok) throw new Error(data?.message ?? "Refresh failed.");
      setStatus("done");
      setMessage(`${data?.records ?? 0} records · ${data?.mode ?? "snapshot"}`);
      router.refresh();
      window.setTimeout(() => setStatus("idle"), 2500);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Refresh failed.");
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={refresh}
        disabled={status === "loading"}
        className="btn btn-blue"
      >
        {status === "loading" ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
        ) : (
          <RefreshCw className="h-4 w-4" strokeWidth={2.8} />
        )}
        Refresh catalog
      </button>
      {message ? (
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-mute">{message}</p>
      ) : null}
    </div>
  );
}
