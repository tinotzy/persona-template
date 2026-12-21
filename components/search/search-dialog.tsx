"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft, Loader2, Search, X } from "lucide-react";

import type { Template } from "@/lib/data/types";
import { formatDuration } from "@/lib/format";

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
}

interface SearchResponse {
  items: Template[];
}

export function SearchDialog({ open, onClose }: SearchDialogProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Template[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setItems([]);
    setStatus("idle");
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (term.length === 0) {
      setItems([]);
      setStatus("idle");
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setStatus("loading");
      fetch(`/api/templates?q=${encodeURIComponent(term)}&limit=7`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Request failed (${response.status})`);
          return (await response.json()) as SearchResponse;
        })
        .then((data) => {
          setItems(Array.isArray(data.items) ? data.items : []);
          setStatus("idle");
          setActive(0);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setStatus("error");
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const navigateToTemplate = useCallback(
    (id: string) => {
      onClose();
      router.push(`/t/${id}`);
    },
    [onClose, router],
  );

  const navigateToAll = useCallback(
    (term: string) => {
      onClose();
      router.push(`/explore?q=${encodeURIComponent(term)}`);
    },
    [onClose, router],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((current) => Math.min(current + 1, Math.max(items.length - 1, 0)));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((current) => Math.max(current - 1, 0));
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const nodes = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (!first || !last) return;
        const activeElement = document.activeElement;
        if (!event.shiftKey && activeElement === last) {
          event.preventDefault();
          first.focus();
        } else if (
          event.shiftKey &&
          (activeElement === first || activeElement === panelRef.current)
        ) {
          event.preventDefault();
          last.focus();
        }
        return;
      }
      if (event.key === "Enter") {
        const selected = items[active];
        if (selected) {
          event.preventDefault();
          navigateToTemplate(selected.id);
        } else if (query.trim()) {
          event.preventDefault();
          navigateToAll(query.trim());
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, active, query, navigateToTemplate, navigateToAll, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-ink/50 px-4 pb-10 pt-24 sm:pt-28"
      role="dialog"
      aria-modal="true"
      aria-label="Search templates"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-paper shadow-lift"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-5 w-5 shrink-0 text-ink-mute" strokeWidth={2.2} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari judul, kreator, lagu…"
            aria-label="Cari template"
            className="h-16 w-full min-w-0 bg-transparent text-[14px] placeholder:text-ink-mute/70 focus:outline-none"
            autoComplete="off"
            spellCheck={false}
          />
          {status === "loading" ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin" strokeWidth={2.6} />
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-paper transition-colors hover:bg-paper-dim"
            aria-label="Tutup pencarian"
          >
            <X className="h-4 w-4" strokeWidth={3} />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto">
          {status === "error" ? (
            <p className="px-5 py-8 text-sm text-ink-mute">
              Pencarian lagi nggak tersedia. Cek koneksi lalu coba lagi — katalognya
              tetap bisa dibuka.
            </p>
          ) : null}

          {status !== "error" && query.trim() === "" ? (
            <div className="px-5 py-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
                Coba
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {["JJ", "9:16", "1:1", "Alight", "foto"].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setQuery(suggestion)}
                    className="tag bg-paper transition-colors hover:bg-accent/10 hover:text-accent"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {status !== "error" && query.trim() !== "" && items.length === 0 && status === "idle" ? (
            <div className="px-5 py-8">
              <p className="text-[15px] font-bold">Nggak ada yang cocok</p>
              <p className="mt-2 text-[13px] text-ink-mute">
                Nggak ada yang terbit di sumber dengan kata “{query.trim()}”. Coba kata
                yang lebih pendek, rasio kayak 9:16, atau handle kreator.
              </p>
            </div>
          ) : null}

          {items.length > 0 ? (
            <ul className="divide-y divide-line border-t-0">
              {items.map((item, index) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => navigateToTemplate(item.id)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                      index === active ? "bg-paper-dim" : "hover:bg-paper-dim/60"
                    }`}
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-bold text-paper">
                      {item.app === "capcut" ? "CC" : item.app === "alight-motion" ? "AM" : "??"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-sans text-sm font-semibold">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-ink-mute">
                        #{item.id} · {item.ratio ?? "rasio n/a"} ·{" "}
                        {item.slots === null ? "slot n/a" : `${item.slots} foto`}
                        {formatDuration(item.durationS)
                          ? ` · ${formatDuration(item.durationS)}`
                          : ""}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ink-mute" strokeWidth={2.2} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper-dim px-4 py-3 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-mute">
          <span className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <CornerDownLeft className="h-3.5 w-3.5" /> buka
            </span>
            <span className="hidden sm:inline">↑ ↓ navigasi</span>
            <span className="hidden sm:inline">esc tutup</span>
          </span>
          {query.trim() ? (
            <button
              type="button"
              onClick={() => navigateToAll(query.trim())}
              className="text-yellow underline decoration-dotted underline-offset-4"
            >
              See every result
            </button>
          ) : (
            <span>{items.length} preview results</span>
          )}
        </div>
      </div>
    </div>
  );
}
