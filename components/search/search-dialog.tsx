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
        className="w-full max-w-2xl rounded-xl border border-line bg-paper shadow-card-lg"
      >
        <div className="flex items-center gap-3 border-b-[3px] border-ink px-4">
          <Search className="h-5 w-5 shrink-0" strokeWidth={2.6} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="SEARCH TITLES, CREATORS, SONGS…"
            aria-label="Search templates"
            className="h-16 w-full min-w-0 bg-transparent font-mono text-xs uppercase tracking-[0.12em] placeholder:text-ink-mute/60 focus:outline-none"
            autoComplete="off"
            spellCheck={false}
          />
          {status === "loading" ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin" strokeWidth={2.6} />
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-paper transition-colors hover:bg-coral"
            aria-label="Close search"
          >
            <X className="h-4 w-4" strokeWidth={3} />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto">
          {status === "error" ? (
            <p className="px-5 py-8 text-sm text-ink-mute">
              Search is unavailable right now. Check your connection and try
              again — the catalog itself is still browsable.
            </p>
          ) : null}

          {status !== "error" && query.trim() === "" ? (
            <div className="px-5 py-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-mute">
                Try
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {["JJ", "9:16", "1:1", "Alight", "photo"].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setQuery(suggestion)}
                    className="tag bg-paper transition-colors hover:bg-yellow"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {status !== "error" && query.trim() !== "" && items.length === 0 && status === "idle" ? (
            <div className="px-5 py-8">
              <p className="font-display text-lg">No match in the index</p>
              <p className="mt-2 text-sm text-ink-mute">
                Nothing published upstream matches “{query.trim()}”. Try a shorter
                term, a ratio like 9:16, or a creator handle.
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
                      index === active ? "bg-yellow" : "hover:bg-paper-dim"
                    }`}
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-ink font-mono text-[10px] text-paper">
                      {item.app === "capcut" ? "CC" : item.app === "alight-motion" ? "AM" : "??"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-sans text-sm font-semibold">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
                        #{item.id} · {item.ratio ?? "ratio n/a"} ·{" "}
                        {item.slots === null ? "slots n/a" : `${item.slots} slots`}
                        {formatDuration(item.durationS)
                          ? ` · ${formatDuration(item.durationS)}`
                          : ""}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t-[3px] border-ink bg-ink px-4 py-3 font-mono text-[10px] uppercase tracking-[0.16em] text-paper/70">
          <span className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <CornerDownLeft className="h-3.5 w-3.5" /> open
            </span>
            <span className="hidden sm:inline">↑ ↓ navigate</span>
            <span className="hidden sm:inline">esc close</span>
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
