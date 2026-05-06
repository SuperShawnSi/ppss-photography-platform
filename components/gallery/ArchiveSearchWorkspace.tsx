"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { buildFilterHref, parseFilterSearchParams, type GalleryFilters } from "@/lib/gallery/filter-query";
import { emitSiteEvent } from "@/lib/client/site-events";

type CategoryItem = {
  id: string;
  name: string;
  slug: string;
};

type TagItem = {
  id: string;
  name: string;
  slug: string;
};

type ArchiveSearchWorkspaceProps = {
  initialFilters: GalleryFilters;
  categories: CategoryItem[];
  tags: TagItem[];
};

const CATEGORY_PREVIEW_COUNT = 6;
const TAG_PREVIEW_COUNT = 12;

function readFiltersFromLocation(): GalleryFilters {
  const params = new URLSearchParams(window.location.search);
  return readFiltersFromSearchParams(params);
}

function readFiltersFromSearchParams(params: URLSearchParams): GalleryFilters {
  const raw: Record<string, string | string[] | undefined> = {};

  for (const [key, value] of params.entries()) {
    const existing = raw[key];
    if (existing === undefined) {
      raw[key] = value;
    } else if (Array.isArray(existing)) {
      raw[key] = [...existing, value];
    } else {
      raw[key] = [existing, value];
    }
  }

  return parseFilterSearchParams(raw);
}

function writeFiltersToUrl(filters: GalleryFilters) {
  const href = buildFilterHref(filters, {}, "/categories");
  window.history.replaceState(window.history.state, "", href);
}

function hasAnyAppliedFilter(filters: GalleryFilters) {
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

function appendSourceParam(href: string, source: "categories" | "home") {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  params.set("from", source);
  const next = params.toString();
  return next ? `${path}?${next}` : path;
}

export function ArchiveSearchWorkspace({ initialFilters, categories, tags }: ArchiveSearchWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchParamText = searchParams.toString();
  const locationFilters = useMemo(() => readFiltersFromSearchParams(searchParams), [searchParams]);
  const initialResolvedFilters = searchParamText ? locationFilters : initialFilters;
  const [filters, setFilters] = useState<GalleryFilters>(initialResolvedFilters);
  const [searchDraft, setSearchDraft] = useState(initialResolvedFilters.q ?? "");
  const [isApplying, setIsApplying] = useState(false);
  const [categoryPage, setCategoryPage] = useState(0);
  const [tagPage, setTagPage] = useState(0);
  const [categoryDirection, setCategoryDirection] = useState<1 | -1>(1);
  const [tagDirection, setTagDirection] = useState<1 | -1>(1);
  const [applyHint, setApplyHint] = useState<string | null>(null);
  const applyTimeoutRef = useRef<number | null>(null);
  const sortedCategories = useMemo(
    () => [...categories].sort((left, right) => left.name.localeCompare(right.name, "en", { sensitivity: "base" })),
    [categories],
  );
  const sortedTags = useMemo(
    () => [...tags].sort((left, right) => left.name.localeCompare(right.name, "en", { sensitivity: "base" })),
    [tags],
  );
  const normalizedDraft = searchDraft.trim();
  const normalizedAppliedKeyword = (filters.q ?? "").trim();
  const hasKeywordInput = normalizedDraft.length > 0;
  const isKeywordApplied = normalizedDraft === normalizedAppliedKeyword;
  const canApplyKeyword = hasKeywordInput && !isKeywordApplied;
  const canToggleKeyword = canApplyKeyword || isKeywordApplied;
  const hasAnyApplySelection = hasAnyAppliedFilter(filters);

  useEffect(() => {
    function syncFromLocation() {
      const next = readFiltersFromLocation();
      setFilters(next);
      setSearchDraft(next.q ?? "");
      setApplyHint(null);
    }

    window.addEventListener("popstate", syncFromLocation);
    window.addEventListener("pageshow", syncFromLocation);
    return () => {
      window.removeEventListener("popstate", syncFromLocation);
      window.removeEventListener("pageshow", syncFromLocation);
    };
  }, []);

  const updateFilters = useCallback((next: GalleryFilters) => {
    setFilters(next);
    writeFiltersToUrl(next);
    setApplyHint(null);
  }, []);

  const onCategoryToggle = useCallback(
    (slug: string) => {
      const nextCategory = filters.category === slug ? undefined : slug;
      if (nextCategory) {
        const nextIndex = sortedCategories.findIndex((category) => category.slug === nextCategory);
        if (nextIndex >= 0) {
          setCategoryPage(Math.floor(nextIndex / CATEGORY_PREVIEW_COUNT));
        }
      }

      updateFilters({
        ...filters,
        category: nextCategory,
      });
    },
    [filters, sortedCategories, updateFilters],
  );

  const onTagToggle = useCallback(
    (slug: string) => {
      const nextTags = filters.tags.includes(slug)
        ? filters.tags.filter((item) => item !== slug)
        : [...filters.tags, slug];

      updateFilters({
        ...filters,
        tags: nextTags,
      });
    },
    [filters, updateFilters],
  );

  const beginApplyingAndNavigate = useCallback(
    (href: string) => {
      setIsApplying(true);
      setApplyHint(null);
      if (applyTimeoutRef.current) {
        window.clearTimeout(applyTimeoutRef.current);
      }
      applyTimeoutRef.current = window.setTimeout(() => {
        setIsApplying(false);
        applyTimeoutRef.current = null;
      }, 10000);
      router.push(href);
    },
    [router],
  );

  const onSearchSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (isKeywordApplied) {
        updateFilters({
          ...filters,
          q: undefined,
        });
        return;
      }
      updateFilters({
        ...filters,
        q: normalizedDraft || undefined,
      });
    },
    [filters, isKeywordApplied, normalizedDraft, updateFilters],
  );

  const onClear = useCallback(() => {
    const next: GalleryFilters = { tags: [] };
    setSearchDraft("");
    updateFilters(next);
  }, [updateFilters]);

  const applyHref = useMemo(() => appendSourceParam(buildFilterHref(filters, {}, "/"), "categories"), [filters]);

  useEffect(() => {
    router.prefetch(applyHref);
  }, [applyHref, router]);

  useEffect(() => {
    return () => {
      if (applyTimeoutRef.current) {
        window.clearTimeout(applyTimeoutRef.current);
      }
    };
  }, []);

  const onApplyToGallery = useCallback(() => {
    if (!hasAnyApplySelection) {
      setApplyHint("Please select at least one filter.");
      return;
    }
    emitSiteEvent({
      eventType: "search_apply",
      path: applyHref,
      metadata: {
        category: filters.category ?? null,
        tagsCount: filters.tags.length,
        hasKeyword: Boolean((filters.q ?? "").trim()),
        sort: filters.sort ?? "default",
      },
    });
    beginApplyingAndNavigate(applyHref);
  }, [applyHref, beginApplyingAndNavigate, filters, hasAnyApplySelection]);

  const onShowAllPhotos = useCallback(() => {
    emitSiteEvent({
      eventType: "search_apply",
      path: "/?view=results&from=categories",
      metadata: {
        source: "show_all",
      },
    });
    beginApplyingAndNavigate("/?view=results&from=categories");
  }, [beginApplyingAndNavigate]);

  const categoryPageCount = Math.max(Math.ceil(sortedCategories.length / CATEGORY_PREVIEW_COUNT), 1);
  const tagPageCount = Math.max(Math.ceil(sortedTags.length / TAG_PREVIEW_COUNT), 1);
  const activeCategoryIndex = filters.category
    ? sortedCategories.findIndex((category) => category.slug === filters.category)
    : -1;
  const activeCategoryPage = activeCategoryIndex >= 0 ? Math.floor(activeCategoryIndex / CATEGORY_PREVIEW_COUNT) : -1;
  const effectiveCategoryPage = activeCategoryPage >= 0 ? activeCategoryPage : Math.min(categoryPage, categoryPageCount - 1);
  const effectiveTagPage = Math.min(tagPage, tagPageCount - 1);

  const visibleCategories = useMemo(() => {
    const start = effectiveCategoryPage * CATEGORY_PREVIEW_COUNT;
    return sortedCategories.slice(start, start + CATEGORY_PREVIEW_COUNT);
  }, [effectiveCategoryPage, sortedCategories]);
  const paddedVisibleCategories = useMemo(
    () => [...visibleCategories, ...new Array(Math.max(CATEGORY_PREVIEW_COUNT - visibleCategories.length, 0)).fill(null)],
    [visibleCategories],
  );

  const visibleTags = useMemo(() => {
    const start = effectiveTagPage * TAG_PREVIEW_COUNT;
    const pageItems = sortedTags.slice(start, start + TAG_PREVIEW_COUNT);
    const selectedOnPage = pageItems.filter((tag) => filters.tags.includes(tag.slug));
    const unselectedOnPage = pageItems.filter((tag) => !filters.tags.includes(tag.slug));
    return [...selectedOnPage, ...unselectedOnPage];
  }, [effectiveTagPage, filters.tags, sortedTags]);
  const paddedVisibleTags = useMemo(
    () => [...visibleTags, ...new Array(Math.max(TAG_PREVIEW_COUNT - visibleTags.length, 0)).fill(null)],
    [visibleTags],
  );

  return (
    <>
      {isApplying ? (
        <div className="fixed inset-0 z-[140] flex items-center justify-center bg-background/65 backdrop-blur-[2px]">
          <div className="inline-flex items-center gap-3 rounded-full border border-border bg-background/90 px-5 py-2.5 text-[11px] uppercase tracking-[0.2em] text-foreground shadow-[0_14px_30px_-20px_rgba(0,0,0,0.45)]">
            <span className="material-symbols-outlined animate-spin text-base leading-none">autorenew</span>
            Applying Filters
          </div>
        </div>
      ) : null}

      <section className="animate-fade-up delay-100">
        <div className="flex min-h-[32rem] flex-col border-t border-border xl:min-h-[42rem]">
          <AnimatePresence mode="wait" initial={false} custom={categoryDirection}>
            <motion.div
              key={`category-page-${effectiveCategoryPage}`}
              custom={categoryDirection}
              initial={{ opacity: 0, x: categoryDirection > 0 ? 10 : -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: categoryDirection > 0 ? -10 : 10 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {paddedVisibleCategories.map((cat, index) => {
                if (!cat) {
                  return (
                    <div
                      key={`category-placeholder-${index}`}
                      className="flex w-full flex-col gap-2 border-b border-border/30 py-5 text-left xl:flex-row xl:items-start xl:justify-between xl:gap-3 xl:py-8"
                      aria-hidden="true"
                    >
                      <span className="invisible flex min-w-0 items-center gap-3">
                        <span className="inline-block h-2 w-2 shrink-0 rounded-full ring-1 ring-border" />
                        <span className="min-w-0 break-words text-[clamp(1.52rem,4.4vw,2.35rem)] leading-[1.08] font-light italic tracking-tight xl:text-5xl xl:leading-[1.04]">
                          Placeholder
                        </span>
                      </span>
                    </div>
                  );
                }
                const isActive = filters.category === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onCategoryToggle(cat.slug)}
                    className={`group flex w-full flex-col gap-2 border-b border-border py-5 text-left transition-all duration-300 hover:bg-foreground/5 xl:flex-row xl:items-start xl:justify-between xl:gap-3 xl:py-8 xl:hover:px-4 ${
                      isActive ? "bg-foreground/[0.07] px-4" : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`inline-block h-2 w-2 shrink-0 rounded-full transition-colors ${
                          isActive ? "bg-foreground" : "bg-transparent ring-1 ring-border"
                        }`}
                      />
                      <span className="min-w-0 break-words text-[clamp(1.52rem,4.4vw,2.35rem)] leading-[1.08] font-light italic tracking-tight transition-colors duration-200 xl:text-5xl xl:leading-[1.04]">
                        {cat.name}
                      </span>
                    </span>
                    {isActive ? (
                      <span className="hidden text-[10px] uppercase tracking-[0.22em] text-foreground xl:inline-flex xl:self-auto">Selected</span>
                    ) : null}
                  </button>
                );
              })}
            </motion.div>
          </AnimatePresence>
          {categoryPageCount > 1 ? (
            <div className="flex items-center justify-center gap-4 border-b border-border py-4">
              <button
                type="button"
                onClick={() => {
                  setCategoryDirection(-1);
                  setCategoryPage(Math.max(effectiveCategoryPage - 1, 0));
                }}
                disabled={effectiveCategoryPage === 0}
                className="inline-flex items-center text-text-soft transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                aria-label="Previous category page"
              >
                <span className="material-symbols-outlined text-[18px] leading-none">chevron_left</span>
              </button>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-text-soft">
                {effectiveCategoryPage + 1} / {categoryPageCount}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCategoryDirection(1);
                  setCategoryPage(Math.min(effectiveCategoryPage + 1, categoryPageCount - 1));
                }}
                disabled={effectiveCategoryPage >= categoryPageCount - 1}
                className="inline-flex items-center text-text-soft transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                aria-label="Next category page"
              >
                <span className="material-symbols-outlined text-[18px] leading-none">chevron_right</span>
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <section className="animate-fade-up delay-200">
        <div className="space-y-16 lg:sticky lg:top-40">
          <div>
            <p className="mb-8 font-mono text-[10px] uppercase tracking-[0.3em] text-text-soft transition-colors duration-200">Tags</p>
            <AnimatePresence mode="wait" initial={false} custom={tagDirection}>
              <motion.div
                key={`tag-page-${effectiveTagPage}`}
                custom={tagDirection}
                initial={{ opacity: 0, x: tagDirection > 0 ? 8 : -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: tagDirection > 0 ? -8 : 8 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="min-h-[10.5rem] md:min-h-[12rem] flex flex-wrap gap-x-6 gap-y-4"
              >
                {paddedVisibleTags.map((tag, index) => {
                  if (!tag) {
                    return (
                      <span
                        key={`tag-placeholder-${index}`}
                        className="invisible inline-flex rounded-full border border-transparent px-3 py-1 text-sm md:text-base font-light italic"
                        aria-hidden="true"
                      >
                        #placeholder
                      </span>
                    );
                  }
                  const isActive = filters.tags.includes(tag.slug);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => onTagToggle(tag.slug)}
                      className={`relative rounded-full border px-3 py-1 text-sm md:text-base font-light italic transition-all duration-200 ${
                        isActive
                          ? "border-foreground/60 bg-foreground/12 text-foreground shadow-[0_0_0_1px_rgba(17,25,33,0.16)]"
                          : "border-transparent text-text-soft hover:-translate-y-[1px] hover:border-border hover:bg-foreground/[0.04] hover:text-foreground"
                      }`}
                    >
                      #{tag.name}
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
            {tagPageCount > 1 ? (
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTagDirection(-1);
                    setTagPage(Math.max(effectiveTagPage - 1, 0));
                  }}
                  disabled={effectiveTagPage === 0}
                  className="inline-flex items-center text-text-soft transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Previous tag page"
                >
                  <span className="material-symbols-outlined text-[18px] leading-none">chevron_left</span>
                </button>
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-text-soft">
                  {effectiveTagPage + 1} / {tagPageCount}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTagDirection(1);
                    setTagPage(Math.min(effectiveTagPage + 1, tagPageCount - 1));
                  }}
                  disabled={effectiveTagPage >= tagPageCount - 1}
                  className="inline-flex items-center text-text-soft transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Next tag page"
                >
                  <span className="material-symbols-outlined text-[18px] leading-none">chevron_right</span>
                </button>
              </div>
            ) : null}
          </div>

          <div className="pt-12 border-t border-border">
            <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.3em] text-text-soft transition-colors duration-200">Search Archive</p>
            <form
              onSubmit={onSearchSubmit}
              className="group relative overflow-visible rounded-lg border border-transparent px-2 py-1 transition-all duration-200 hover:border-border/70 hover:bg-foreground/[0.03] focus-within:border-foreground/45 focus-within:bg-foreground/[0.04] focus-within:shadow-[0_0_0_1px_rgba(17,25,33,0.15)]"
            >
              <input
                name="q"
                type="text"
                placeholder="Keywords..."
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                className="w-full bg-transparent border-b border-border py-4 pr-[11rem] text-xl font-light text-foreground outline-none placeholder:font-serif placeholder:text-text-soft/80 placeholder:italic focus:border-foreground transition-colors"
              />
              <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft("");
                    updateFilters({
                      ...filters,
                      q: undefined,
                    });
                  }}
                  className={`text-[10px] uppercase tracking-[0.2em] transition-colors ${
                    hasKeywordInput || filters.q ? "text-text-soft hover:text-foreground" : "pointer-events-none text-transparent"
                  }`}
                >
                  Clear
                </button>
                <button
                  type="submit"
                  aria-label="Apply keyword filter"
                  disabled={!canToggleKeyword}
                  className={`rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.2em] transition-all ${
                    canApplyKeyword
                      ? "border-foreground/55 bg-foreground/10 text-foreground hover:bg-foreground hover:text-background"
                      : isKeywordApplied && hasKeywordInput
                        ? "border-foreground/35 bg-foreground/10 text-foreground/85"
                        : "border-border text-text-soft hover:text-foreground"
                  } disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-text-soft`}
                >
                  {canApplyKeyword ? "Apply" : isKeywordApplied && hasKeywordInput ? "Unapply" : "Keyword"}
                </button>
              </div>
            </form>
            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={onApplyToGallery}
                  className={`group inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border px-4 text-xs uppercase tracking-[0.2em] transition-all duration-300 active:scale-[0.98] sm:col-span-2 ${
                    hasAnyApplySelection
                      ? "border-foreground/55 text-foreground hover:bg-foreground hover:text-background"
                      : "border-border text-foreground hover:border-foreground hover:bg-foreground hover:text-background"
                  }`}
                >
                  Apply to Gallery
                  <span className="material-symbols-outlined text-sm transition-transform duration-300 group-hover:translate-x-1">arrow_forward</span>
                </button>
                <button
                  type="button"
                  onClick={onShowAllPhotos}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-border px-4 text-xs uppercase tracking-[0.2em] text-text-soft transition-all duration-300 hover:border-foreground hover:bg-foreground hover:text-background"
                >
                  Show All Photos
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-border px-4 text-xs uppercase tracking-[0.2em] text-text-soft transition-all duration-300 hover:border-foreground hover:bg-foreground hover:text-background"
                >
                  Clear
                </button>
            </div>
            {applyHint ? (
              <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-text-soft">
                <span className="material-symbols-outlined text-[12px] leading-none">info</span>
                {applyHint}
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}
