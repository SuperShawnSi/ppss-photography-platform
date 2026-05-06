"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ResultSortControl } from "@/components/gallery/ResultSortControl";
import { buildFilterHref, type FilterSort, type GalleryFilters } from "@/lib/gallery/filter-query";

const SORT_LABEL_MAP: Record<NonNullable<GalleryFilters["sort"]>, string> = {
  newest: "Newest",
  oldest: "Oldest",
  title_asc: "A → Z",
  title_desc: "Z → A",
};

function hasActiveFilters(filters: GalleryFilters): boolean {
  return Boolean(
    filters.category ||
      filters.q ||
      filters.tags.length > 0 ||
      typeof filters.focalMin === "number" ||
      typeof filters.focalMax === "number" ||
      typeof filters.apertureMin === "number" ||
      typeof filters.apertureMax === "number" ||
      filters.sort,
  );
}

export function ActiveFilterBar({
  filters,
  categoryDisplayName,
  summaryText,
  entrySource,
}: {
  filters: GalleryFilters;
  categoryDisplayName?: string;
  summaryText: string;
  entrySource?: "home" | "categories";
}) {
  const router = useRouter();
  const [isNavigating, setIsNavigating] = useState(false);
  const hasFilters = hasActiveFilters(filters);
  const canClear = hasFilters;
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const beginNavigate = useCallback(() => {
    if (isNavigating) return false;
    setIsNavigating(true);
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = window.setTimeout(() => {
      setIsNavigating(false);
      timeoutRef.current = null;
    }, 9000);
    return true;
  }, [isNavigating]);

  const navigateTo = useCallback(
    (href: string) => {
      if (!beginNavigate()) return;
      router.push(href);
    },
    [beginNavigate, router],
  );

  const appendEntrySource = useCallback(
    (href: string) => {
      if (!entrySource) return href;
      const [path, query = ""] = href.split("?");
      const params = new URLSearchParams(query);
      params.set("from", entrySource);
      const next = params.toString();
      return next ? `${path}?${next}` : path;
    },
    [entrySource],
  );

  const buildChipHref = useCallback(
    (patch: Partial<GalleryFilters>) => {
      const href = buildFilterHref(filters, patch);
      const normalized = href === "/" ? "/?view=results" : href;
      return appendEntrySource(normalized);
    },
    [appendEntrySource, filters],
  );

  const backHref = entrySource === "categories" ? "/categories" : entrySource === "home" ? "/" : null;

  const onSortSelect = useCallback(
    (sort: FilterSort) => {
      navigateTo(buildChipHref({ sort }));
    },
    [buildChipHref, navigateTo],
  );

  const chipClassName = `inline-flex max-w-full items-center gap-2 rounded-full border border-border px-2.5 py-1 text-[10px] font-mono tracking-[0.08em] text-foreground transition-colors sm:px-3 sm:text-[11px] sm:uppercase sm:tracking-[0.16em] ${
    isNavigating ? "cursor-wait opacity-70" : "hover:bg-foreground hover:text-background"
  }`;
  const statusLabel = isNavigating ? "Applying Filter" : hasFilters ? "Active Filter" : "Archive View";

  return (
    <section className="mb-8 rounded-lg border border-border/70 px-3 py-3 scroll-fade-up sm:px-5 sm:py-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-2.5 text-[10px] font-mono uppercase tracking-[0.16em] text-text-soft sm:gap-3 sm:text-[11px] sm:tracking-[0.2em]">
          {backHref ? (
            <button
              type="button"
              onClick={() => navigateTo(backHref)}
              disabled={isNavigating}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border/80 bg-background/86 px-3 text-[10px] font-mono uppercase tracking-[0.14em] text-text-soft shadow-[0_10px_22px_-16px_rgba(0,0,0,0.42)] backdrop-blur-md transition-colors hover:bg-foreground hover:text-background disabled:cursor-wait disabled:opacity-70 sm:text-[11px] sm:tracking-[0.16em]"
            >
              <span className="material-symbols-outlined text-[14px] leading-none">arrow_back</span>
              Back
            </button>
          ) : null}
          <span className={`inline-block h-2 w-2 rounded-full ${isNavigating ? "bg-foreground/70 animate-pulse" : "bg-emerald-500"}`} />
          <span>{statusLabel}</span>
        </div>
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <div className="font-mono text-[10px] tracking-[0.1em] text-text-soft sm:text-[11px] sm:uppercase sm:tracking-[0.18em]">
            {isNavigating ? "Loading frames..." : summaryText}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <ResultSortControl filters={filters} isBusy={isNavigating} onSortSelect={onSortSelect} />
            {canClear ? (
              <button
                type="button"
                onClick={() => navigateTo(appendEntrySource("/?view=results"))}
                disabled={isNavigating}
                className="inline-flex h-7 items-center rounded-full border border-red-300 px-2.5 text-[10px] leading-none font-mono tracking-[0.1em] text-red-500 transition-colors hover:bg-red-500 hover:text-white disabled:cursor-wait disabled:opacity-70 sm:px-3 sm:text-[11px] sm:uppercase sm:tracking-[0.16em]"
              >
                Clear
              </button>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex h-7 items-center rounded-full border border-foreground/18 bg-foreground/10 px-2.5 text-[10px] leading-none font-mono tracking-[0.1em] text-foreground/45 pointer-events-none select-none sm:px-3 sm:text-[11px] sm:uppercase sm:tracking-[0.16em]"
              >
                Clear
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
        {filters.category ? (
          <button
            type="button"
            onClick={() => navigateTo(buildChipHref({ category: undefined }))}
            disabled={isNavigating}
            className={chipClassName}
            title={`Collection: ${categoryDisplayName ?? filters.category}`}
          >
            <span className="truncate">Collection: {categoryDisplayName ?? filters.category}</span>
          </button>
        ) : null}

        {filters.q ? (
          <button
            type="button"
            onClick={() => navigateTo(buildChipHref({ q: undefined }))}
            disabled={isNavigating}
            className={chipClassName}
            title={`Keyword: ${filters.q}`}
          >
            <span className="truncate">Keyword: {filters.q}</span>
          </button>
        ) : null}

        {filters.tags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => navigateTo(buildChipHref({ tags: filters.tags.filter((item) => item !== tag) }))}
            disabled={isNavigating}
            className={chipClassName}
            title={`Tag: ${tag}`}
          >
            <span className="truncate">Tag: {tag}</span>
          </button>
        ))}

        {filters.sort ? (
          <button
            type="button"
            onClick={() => navigateTo(buildChipHref({ sort: undefined }))}
            disabled={isNavigating}
            className={chipClassName}
            title={`Sort: ${SORT_LABEL_MAP[filters.sort]}`}
          >
            <span className="truncate">Sort: {SORT_LABEL_MAP[filters.sort]}</span>
          </button>
        ) : null}
      </div>

      <p className="mt-3 text-[10px] font-mono tracking-[0.08em] text-text-soft sm:uppercase sm:tracking-[0.16em]">
        {filters.sort
          ? "Sort mode: read left to right, then top to bottom."
          : "Order tip: read each column top to bottom, then move left to right."}
      </p>
    </section>
  );
}
