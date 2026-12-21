"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Filter,
  Loader2,
  RotateCcw,
  Search,
  Shuffle,
  X,
} from "lucide-react";

import { SkeletonCard } from "@/components/ui/skeletons";
import { TemplateCard } from "@/components/templates/template-card";
import { cn } from "@/lib/cn";
import { SORT_OPTIONS } from "@/lib/data/query";
import type {
  CatalogResult,
  Facet,
  NormalizedQuery,
  Template,
} from "@/lib/data/types";

interface CatalogBrowserProps {
  initial: CatalogResult;
  initialQuery: NormalizedQuery;
  /** When set, the app filter is fixed (used by /capcut and /alight-motion). */
  lockedApp?: "capcut" | "alight-motion";
  syncUrl?: boolean;
  emptyMessage?: string;
}

type Status = "idle" | "loading" | "loadingMore" | "error";

function toParams(query: NormalizedQuery, page: number): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.app !== "all") params.set("app", query.app);
  if (query.ratio !== "all") params.set("ratio", query.ratio);
  if (query.duration !== "all") params.set("duration", query.duration);
  if (query.slots !== "all") params.set("slots", query.slots);
  if (query.sort !== "source") params.set("sort", query.sort);
  if (page > 1) params.set("page", String(page));
  return params;
}

function dedupe(items: Template[]): Template[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function facetOptions(facets: Facet[]): Facet[] {
  return facets.filter((facet) => facet.count > 0 || facet.value === "all");
}

export function CatalogBrowser({
  initial,
  initialQuery,
  lockedApp,
  syncUrl = true,
  emptyMessage,
}: CatalogBrowserProps) {
  const router = useRouter();

  const [filters, setFilters] = useState<NormalizedQuery>(initialQuery);
  const [searchDraft, setSearchDraft] = useState(initialQuery.q);
  const [items, setItems] = useState<Template[]>(initial.items);
  const [meta, setMeta] = useState({
    total: initial.total,
    page: initial.page,
    pageCount: initial.pageCount,
    hasMore: initial.hasMore,
    facets: initial.facets,
  });
  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const requestIdRef = useRef(0);
  const filtersRef = useRef(filters);
  const firstRunRef = useRef(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const load = useCallback(
    async (page: number, mode: "replace" | "append", signal?: AbortSignal) => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      setStatus(mode === "replace" ? "loading" : "loadingMore");
      setErrorMessage(null);

      try {
        const params = toParams(filtersRef.current, page);
        const response = await fetch(`/api/templates?${params.toString()}`, {
          signal,
          headers: { accept: "application/json" },
        });
        if (!response.ok) throw new Error(`Request failed with status ${response.status}`);

        const data = (await response.json()) as CatalogResult & { error?: string };
        if (data.error) throw new Error(data.error);
        if (requestId !== requestIdRef.current) return;

        setItems((previous) =>
          mode === "replace" ? data.items : dedupe([...previous, ...data.items]),
        );
        setMeta({
          total: data.total,
          page: data.page,
          pageCount: data.pageCount,
          hasMore: data.hasMore,
          facets: data.facets,
        });
        setStatus("idle");
      } catch (error) {
        if (signal?.aborted) return;
        if (requestId !== requestIdRef.current) return;
        setStatus("error");
        setErrorMessage(
          error instanceof Error ? error.message : "Request katalog gagal.",
        );
      }
    },
    [],
  );

  // Debounce the search box into the filter state.
  useEffect(() => {
    if (searchDraft === filters.q) return;
    const timer = window.setTimeout(() => {
      setFilters((current) => ({ ...current, q: searchDraft, page: 1 }));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchDraft, filters.q]);

  // Refetch whenever the filter signature changes (skip the server-rendered first render).
  const filterKey = useMemo(() => JSON.stringify(filters), [filters]);
  useEffect(() => {
    if (firstRunRef.current) {
      firstRunRef.current = false;
      return;
    }
    const controller = new AbortController();
    void load(1, "replace", controller.signal);
    return () => controller.abort();
  }, [filterKey, load]);

  // Keep the URL shareable without a navigation round-trip.
  useEffect(() => {
    if (!syncUrl) return;
    const params = toParams(filters, 1);
    const query = params.toString();
    const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
    window.history.replaceState(null, "", url);
  }, [filters, syncUrl]);

  // Infinite scroll: appended pages load when the sentinel is near the viewport.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !meta.hasMore || status !== "idle") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void load(meta.page + 1, "append");
        }
      },
      { rootMargin: "700px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [meta.hasMore, meta.page, status, load]);

  const resetFilters = useCallback(() => {
    setSearchDraft("");
    setFilters({
      q: "",
      app: lockedApp ?? "all",
      ratio: "all",
      duration: "all",
      slots: "all",
      sort: "source",
      page: 1,
      limit: initialQuery.limit,
      featuredOnly: false,
    });
  }, [initialQuery.limit, lockedApp]);

  const surpriseMe = useCallback(async () => {
    try {
      const response = await fetch("/api/templates?random=1&limit=1", {
        headers: { accept: "application/json" },
      });
      if (!response.ok) throw new Error("random pick failed");
      const data = (await response.json()) as { items?: Template[] };
      const pick = data.items?.[0];
      if (pick) router.push(`/t/${pick.id}`);
    } catch {
      setErrorMessage("Nggak bisa ambil pilihan acak. Coba lagi sebentar.");
    }
  }, [router]);

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (filters.q) {
      chips.push({
        key: "q",
        label: `“${filters.q}”`,
        clear: () => {
          setSearchDraft("");
          setFilters((current) => ({ ...current, q: "", page: 1 }));
        },
      });
    }
    if (!lockedApp && filters.app !== "all") {
      chips.push({
        key: "app",
        label: filters.app === "capcut" ? "CapCut" : "Alight Motion",
        clear: () => setFilters((current) => ({ ...current, app: "all", page: 1 })),
      });
    }
    if (filters.ratio !== "all") {
      chips.push({
        key: "ratio",
        label: `Ratio ${filters.ratio}`,
        clear: () => setFilters((current) => ({ ...current, ratio: "all", page: 1 })),
      });
    }
    if (filters.duration !== "all") {
      const facet = meta.facets.durations.find((entry) => entry.value === filters.duration);
      chips.push({
        key: "duration",
        label: facet?.label ?? filters.duration,
        clear: () => setFilters((current) => ({ ...current, duration: "all", page: 1 })),
      });
    }
    if (filters.slots !== "all") {
      const facet = meta.facets.slots.find((entry) => entry.value === filters.slots);
      chips.push({
        key: "slots",
        label: facet?.label ?? `${filters.slots} slots`,
        clear: () => setFilters((current) => ({ ...current, slots: "all", page: 1 })),
      });
    }
    if (filters.sort !== "source") {
      const option = SORT_OPTIONS.find((entry) => entry.value === filters.sort);
      chips.push({
        key: "sort",
        label: option?.label ?? filters.sort,
        clear: () => setFilters((current) => ({ ...current, sort: "source", page: 1 })),
      });
    }
    return chips;
  }, [filters, lockedApp, meta.facets.durations, meta.facets.slots]);

  const showSkeleton = status === "loading";
  // Infinite scroll appends pages, so what is on screen is every loaded record —
  // not just the last page. Counting appended pages here would print "73–96"
  // under a grid that is actually showing 1–96.
  const loaded = items.length;
  const rangeStart = meta.total === 0 || loaded === 0 ? 0 : 1;
  const rangeEnd = Math.min(loaded, meta.total);

  return (
    <section aria-label="Template catalog">
      {/* ------------------------------------------------------------- toolbar */}
      <div className="rounded-xl border border-line bg-paper shadow-card">
        <div className="flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              strokeWidth={2.8}
            />
            <input
              type="search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Cari judul, kreator, lagu, atau ID"
              aria-label="Search templates"
              className="field pl-10 pr-10"
            />
            {searchDraft ? (
              <button
                type="button"
                onClick={() => setSearchDraft("")}
                className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-xl border border-line bg-paper hover:bg-coral"
                aria-label="Clear search"
              >
                <X className="h-3 w-3" strokeWidth={3} />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((value) => !value)}
              className="btn btn-paper h-11 px-3 lg:hidden"
              aria-expanded={filtersOpen}
              aria-controls="catalog-filters"
            >
              <Filter className="h-4 w-4" strokeWidth={2.2} />
              Filter
              {activeChips.length > 0 ? (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-paper">
                  {activeChips.length}
                </span>
              ) : null}
            </button>

            <label className="sr-only" htmlFor="sort-select">
              Urutkan template
            </label>
            <select
              id="sort-select"
              value={filters.sort}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  sort: event.target.value as NormalizedQuery["sort"],
                  page: 1,
                }))
              }
              className="select w-auto min-w-[180px]"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={surpriseMe}
              className="btn btn-accent h-11 px-3"
              title="Buka template acak dari indeks"
            >
              <Shuffle className="h-4 w-4" strokeWidth={2.2} />
              <span className="hidden sm:inline">Acak</span>
            </button>
          </div>
        </div>

        {/* desktop filter row */}
        <div
          id="catalog-filters"
          className={cn(
            "border-t-[3px] border-ink bg-paper-dim/60 px-3 py-3 sm:px-4",
            filtersOpen ? "block" : "hidden lg:block",
          )}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {!lockedApp ? (
              <div>
                <span className="eyebrow mb-1.5 block text-ink-mute">Aplikasi</span>
                <div className="flex gap-1.5">
                  {(
                    [
                      { value: "all", label: "Semua" },
                      { value: "capcut", label: "CapCut" },
                      { value: "alight-motion", label: "Alight" },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() =>
                        setFilters((current) => ({ ...current, app: option.value, page: 1 }))
                      }
                      aria-pressed={filters.app === option.value}
                      className={cn(
                        "flex-1 rounded-full border border-line px-2 py-2 text-[11.5px] font-semibold transition-colors",
                        filters.app === option.value
                          ? "bg-ink text-paper"
                          : "bg-paper hover:bg-paper-dim",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div>
              <label className="eyebrow mb-1.5 block text-ink-mute" htmlFor="ratio-select">
                Rasio
              </label>
              <select
                id="ratio-select"
                value={filters.ratio}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, ratio: event.target.value, page: 1 }))
                }
                className="select"
              >
                {facetOptions(meta.facets.ratios).map((facet) => (
                  <option key={facet.value} value={facet.value}>
                    {facet.value === "all" ? "Semua rasio" : facet.value} ({facet.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="eyebrow mb-1.5 block text-ink-mute" htmlFor="duration-select">
                Durasi
              </label>
              <select
                id="duration-select"
                value={filters.duration}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, duration: event.target.value, page: 1 }))
                }
                className="select"
              >
                {facetOptions(meta.facets.durations).map((facet) => (
                  <option key={facet.value} value={facet.value}>
                    {facet.value === "all" ? "Semua durasi" : facet.label} ({facet.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="eyebrow mb-1.5 block text-ink-mute" htmlFor="slots-select">
                Slot foto
              </label>
              <select
                id="slots-select"
                value={filters.slots}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, slots: event.target.value, page: 1 }))
                }
                className="select"
              >
                {facetOptions(meta.facets.slots).map((facet) => (
                  <option key={facet.value} value={facet.value}>
                    {facet.value === "all" ? "Semua jumlah slot" : facet.label} ({facet.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeChips.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.clear}
                  className="tag bg-paper px-2.5 py-2 hover:bg-coral"
                >
                  {chip.label}
                  <X className="h-3 w-3" strokeWidth={3} />
                  <span className="sr-only">Remove filter</span>
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] underline decoration-2 underline-offset-4 hover:text-coral-deep"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={3} />
                Reset all
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* ------------------------------------------------------------- summary */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p
          className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-mute"
          aria-live="polite"
        >
          {showSkeleton
            ? "Filtering…"
            : meta.total === 0
              ? "Nggak ada record yang cocok"
              : `Menampilkan ${rangeStart}–${rangeEnd} dari ${meta.total} record`}
        </p>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-mute/80">
          Sorted by {SORT_OPTIONS.find((option) => option.value === filters.sort)?.label.toLowerCase() ?? "source order"}
        </p>
      </div>

      {/* ---------------------------------------------------------------- grid */}
      {showSkeleton ? (
        <div className="mt-4 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : status === "error" && items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-coral/30 p-8 shadow-card">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" strokeWidth={2.6} />
            <div>
              <h3 className="font-display text-xl">The catalog didn’t load</h3>
              <p className="mt-2 max-w-prose text-sm text-ink-mute">
                {errorMessage ?? "An unexpected error occurred."} The bundled index is
                still available — try again, or browse from the home page.
              </p>
              <button
                type="button"
                onClick={() => void load(1, "replace")}
                className="btn btn-primary mt-4"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={2.8} />
                Retry
              </button>
            </div>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-paper p-8 shadow-card sm:p-12">
          <p className="eyebrow text-ink-mute">0 results</p>
          <h3 className="mt-3 font-display text-3xl leading-none sm:text-4xl">
            Nothing matched
          </h3>
          <p className="mt-3 max-w-prose text-sm text-ink-mute">
            {emptyMessage ??
              "No published record fits every filter at once. Loosen a filter, or search a creator handle instead of a title."}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={resetFilters} className="btn btn-accent">
              <RotateCcw className="h-4 w-4" strokeWidth={2.8} />
              Reset filters
            </button>
            <button type="button" onClick={surpriseMe} className="btn btn-paper">
              <Shuffle className="h-4 w-4" strokeWidth={2.2} />
              Surprise me
            </button>
          </div>
        </div>
      ) : (
        <>
          <div
            data-stagger
            className="mt-4 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
          >
            {items.map((template, index) => (
              <TemplateCard key={template.id} template={template} priority={index < 4} />
            ))}
          </div>

          {status === "loadingMore" ? (
            <div className="mt-4 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <SkeletonCard key={`more-${index}`} />
              ))}
            </div>
          ) : null}

          <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

          <div className="mt-8 flex flex-col items-center gap-3">
            {meta.hasMore ? (
              <button
                type="button"
                onClick={() => void load(meta.page + 1, "append")}
                disabled={status === "loadingMore"}
                className="btn btn-primary min-w-[220px]"
              >
                {status === "loadingMore" ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
                ) : null}
                {status === "loadingMore" ? "Memuat" : "Muat record lagi"}
              </button>
            ) : (
              <p className="rounded-xl border border-line bg-paper px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-mute">
                Sampai sini dulu — {meta.total} record
              </p>
            )}
            {status === "error" && items.length > 0 ? (
              <button
                type="button"
                onClick={() => void load(meta.page + 1, "append")}
                className="font-mono text-[10px] uppercase tracking-[0.14em] underline decoration-2 underline-offset-4"
              >
                Retry loading more
              </button>
            ) : null}
          </div>
        </>
      )}

      <p className="mt-6 border-t-[3px] border-ink pt-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.1em] text-ink-mute">
        Sorting note: the upstream index publishes no publish dates and no view
        counts, so “newest” and “most popular” sorting are deliberately absent.
        Source order mirrors the upstream listing.
      </p>
    </section>
  );
}
