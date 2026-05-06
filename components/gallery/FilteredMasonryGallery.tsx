"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { prefetchPhotoDetail } from "@/lib/client/photo-detail-cache";
import { PhotoGuard } from "@/components/shared/PhotoGuard";

type MasonryPhoto = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  category_name?: string;
};

type SortedRowItem = {
  index: number;
  photo: MasonryPhoto;
  cardWidth: number;
};

type SortedRow = {
  items: SortedRowItem[];
  height: number;
  justify: "between" | "center";
};

type CursorResponse = {
  items: MasonryPhoto[];
  nextCursor: string | null;
};

const LOAD_STEP = 24;
const DEV_AUTOLOAD_SLEEP_MS = process.env.NODE_ENV === "development" ? 900 : 0;
const MANUAL_LOAD_SLEEP_MS = process.env.NODE_ENV === "development" ? 700 : 220;

function distributeByColumn(photos: MasonryPhoto[], columnCount: number) {
  const safeColumnCount = Math.max(1, columnCount);
  const columns: MasonryPhoto[][] = Array.from({ length: safeColumnCount }, () => []);
  const heights = new Array(safeColumnCount).fill(0);

  for (const photo of photos) {
    let targetColumn = 0;
    let targetHeight = heights[0] ?? 0;

    for (let i = 1; i < heights.length; i += 1) {
      if ((heights[i] ?? 0) < targetHeight) {
        targetHeight = heights[i] ?? 0;
        targetColumn = i;
      }
    }

    columns[targetColumn].push(photo);
    const ratio = photo.width > 0 && photo.height > 0 ? photo.height / photo.width : 0.66;
    heights[targetColumn] += ratio;
  }

  return columns;
}

export function FilteredMasonryGallery({
  photos,
  initialNextCursor = null,
}: {
  photos: MasonryPhoto[];
  initialNextCursor?: string | null;
}) {
  const [loadedPhotos, setLoadedPhotos] = useState<MasonryPhoto[]>(photos);
  const [columnCount, setColumnCount] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);
  const [isAutoLoading, setIsAutoLoading] = useState(false);
  const [isManualLoading, setIsManualLoading] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [activeGuardPhotoId, setActiveGuardPhotoId] = useState<string | null>(null);
  const [supportsHover, setSupportsHover] = useState(false);
  const [viewportShortSide, setViewportShortSide] = useState(0);
  const [viewportLongSide, setViewportLongSide] = useState(0);
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const showAutoLoadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideAutoLoadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualLoadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guardShowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoLoadBusyRef = useRef(false);
  const shouldReduceMotion = useReducedMotion();
  const searchParams = useSearchParams();
  const hasActiveSort = Boolean(searchParams.get("sort"));
  const detailQuery = useMemo(() => {
    const params = new URLSearchParams(searchParams.toString());
    const source = params.get("from");
    const entrySource = source === "home" || source === "categories" ? source : null;
    params.delete("from");
    params.delete("entrySource");
    params.set("from", "filters");
    if (entrySource) {
      params.set("entrySource", entrySource);
    }
    const text = params.toString();
    return text ? `?${text}` : "?from=filters";
  }, [searchParams]);
  const filterQueryForApi = useMemo(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("view");
    params.delete("entry");
    params.delete("from");
    params.delete("entrySource");
    return params;
  }, [searchParams]);
  const hasMore = nextCursor !== null;

  const mergeUniquePhotos = useCallback((incoming: MasonryPhoto[]) => {
    setLoadedPhotos((current) => {
      if (incoming.length === 0) return current;
      const seen = new Set(current.map((item) => item.id));
      const next = [...current];
      for (const item of incoming) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        next.push(item);
      }
      return next;
    });
  }, []);

  const fetchCursorPage = useCallback(async () => {
    if (!nextCursor) return null;
    const params = new URLSearchParams(filterQueryForApi.toString());
    params.set("limit", String(LOAD_STEP));
    params.set("cursor", nextCursor);
    const response = await fetch(`/api/gallery/frames?${params.toString()}`, {
      method: "GET",
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`Failed to load more frames (${response.status})`);
    }
    const payload = (await response.json()) as CursorResponse;
    mergeUniquePhotos(payload.items ?? []);
    setNextCursor(payload.nextCursor ?? null);
    return payload;
  }, [nextCursor, filterQueryForApi, mergeUniquePhotos]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    function computeColumns(width: number) {
      if (width < 640) return 2;
      const gap = width >= 768 ? 20 : 16;
      const minCardWidth = width >= 1400 ? 250 : 280;
      const raw = Math.floor((width + gap) / (minCardWidth + gap));
      const normalized = Math.max(2, Math.min(4, raw));
      return normalized;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      const width = entry?.contentRect.width ?? node.clientWidth;
      setContainerWidth((current) => (Math.abs(current - width) < 1 ? current : width));
      const next = computeColumns(width);
      setColumnCount((current) => (current === next ? current : next));
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(hover: hover) and (pointer: fine)");
    const coarseMedia = window.matchMedia("(pointer: coarse)");
    const syncHoverCapability = () => {
      setSupportsHover(media.matches);
      setIsCoarsePointer(coarseMedia.matches);
    };
    const syncViewportMetrics = () => {
      const width = window.innerWidth || 0;
      const height = window.innerHeight || 0;
      setViewportShortSide(Math.min(width, height));
      setViewportLongSide(Math.max(width, height));
    };
    syncHoverCapability();
    syncViewportMetrics();
    media.addEventListener("change", syncHoverCapability);
    coarseMedia.addEventListener("change", syncHoverCapability);
    window.addEventListener("resize", syncViewportMetrics);
    window.addEventListener("orientationchange", syncViewportMetrics);
    return () => {
      media.removeEventListener("change", syncHoverCapability);
      coarseMedia.removeEventListener("change", syncHoverCapability);
      window.removeEventListener("resize", syncViewportMetrics);
      window.removeEventListener("orientationchange", syncViewportMetrics);
    };
  }, []);

  useEffect(() => {
    if (containerWidth >= 1024 || containerWidth <= 0) return;
    if (!hasMore) return;
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (!first?.isIntersecting) return;
        if (autoLoadBusyRef.current) return;
        autoLoadBusyRef.current = true;
        setIsAutoLoading(true);

        const startFetch = async () => {
          try {
            await fetchCursorPage();
          } catch (error) {
            console.error(error);
          } finally {
            if (hideAutoLoadTimerRef.current) {
              clearTimeout(hideAutoLoadTimerRef.current);
            }
            hideAutoLoadTimerRef.current = setTimeout(() => {
              setIsAutoLoading(false);
              autoLoadBusyRef.current = false;
              hideAutoLoadTimerRef.current = null;
            }, 420);
          }
        };

        if (DEV_AUTOLOAD_SLEEP_MS > 0) {
          if (showAutoLoadTimerRef.current) {
            clearTimeout(showAutoLoadTimerRef.current);
          }
          showAutoLoadTimerRef.current = setTimeout(() => {
            showAutoLoadTimerRef.current = null;
            void startFetch();
          }, DEV_AUTOLOAD_SLEEP_MS);
          return;
        }

        void startFetch();
      },
      { root: null, rootMargin: "420px 0px 420px 0px", threshold: 0.01 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [containerWidth, hasMore, fetchCursorPage]);

  useEffect(() => {
    const normalizedParams = new URLSearchParams(searchParams.toString());
    normalizedParams.delete("from");
    normalizedParams.delete("entrySource");
    const queryText = normalizedParams.toString();
    const context = {
      ids: loadedPhotos.map((photo) => photo.id),
      query: queryText,
      updatedAt: Date.now(),
    };
    try {
      sessionStorage.setItem("filtered-gallery-context", JSON.stringify(context));
    } catch {
      // Ignore storage quota and private mode failures.
    }
  }, [loadedPhotos, searchParams]);

  const visiblePhotos = useMemo(() => loadedPhotos, [loadedPhotos]);
  const columns = useMemo(() => distributeByColumn(visiblePhotos, columnCount), [visiblePhotos, columnCount]);
  const isMobileViewport = (containerWidth || 0) < 768;
  const isDesktopLoadMode = containerWidth >= 1024;
  const isTabletViewport = containerWidth >= 768 && containerWidth < 1280;
  const enableReorderAnimation = !shouldReduceMotion && !isMobileViewport;
  const layoutTransition = isTabletViewport
    ? { type: "spring" as const, stiffness: 130, damping: 32, mass: 1.18 }
    : { type: "spring" as const, stiffness: 190, damping: 30, mass: 1.02 };
  const sortedMinGap = containerWidth >= 768 ? 20 : 12;
  const sortedRows = useMemo(() => {
    if (!hasActiveSort) return [] as SortedRow[];

    const maxWidth = containerWidth > 0 ? containerWidth : 1200;
    const minGap = sortedMinGap;
    const isMobileSorted = containerWidth > 0 && containerWidth < 768;
    const isTabletCompactSorted = containerWidth >= 768 && containerWidth < 1024;
    const isIpadAirLikeViewport =
      isCoarsePointer &&
      viewportShortSide >= 780 &&
      viewportShortSide <= 840 &&
      viewportLongSide >= 1120 &&
      viewportLongSide <= 1220;
    const forceSixUnits = isTabletCompactSorted || isIpadAirLikeViewport;
    const mobileUnitCap = isMobileSorted
      ? isIpadAirLikeViewport
        ? 6
        : containerWidth <= 480
          ? 4
          : containerWidth <= 680
            ? 6
            : 8
      : 0;
    const tabletUnitCap = forceSixUnits ? 6 : 0;
    const targetHeight = isMobileSorted
      ? mobileUnitCap >= 8
        ? 154
        : mobileUnitCap >= 6
          ? 164
          : 176
      : containerWidth >= 1536
      ? 286
      : containerWidth >= 1280
      ? 262
      : containerWidth >= 1024
      ? 236
      : 214;
    const minRowHeight = isMobileSorted ? 136 : 174;
    const maxRowHeight = isMobileSorted ? 222 : 302;
    const minItems = isMobileSorted ? 2 : 3;
    const maxItems = isMobileSorted ? (mobileUnitCap >= 8 ? 6 : mobileUnitCap >= 6 ? 5 : 4) : forceSixUnits ? 5 : 8;
    const targetUnits = isMobileSorted ? mobileUnitCap : forceSixUnits ? tabletUnitCap : 6;
    const maxUnits = isMobileSorted ? mobileUnitCap : forceSixUnits ? tabletUnitCap : 8;

    const normalized = visiblePhotos.map((photo, index) => {
      const safeWidth = photo.width > 0 ? photo.width : 3;
      const safeHeight = photo.height > 0 ? photo.height : 2;
      const rawRatio = safeWidth / safeHeight;
      const ratio = Math.min(2.6, Math.max(0.45, rawRatio));
      // Weighted packing rule: landscape counts as 2 slots, portrait as 1 slot.
      const units = ratio >= 1 ? 2 : 1;
      return { index, photo, ratio, units };
    });

    const resolveUnits = (ratio: number) => (ratio >= 1 ? 2 : 1);
    const sumUnits = (items: Array<{ units: number }>) => items.reduce((sum, item) => sum + item.units, 0);

    function buildRow(items: typeof normalized, isLast: boolean, rowUnits: number): SortedRow {
      const available = Math.max(180, maxWidth - minGap * Math.max(0, items.length - 1));
      const ratioSum = Math.max(0.001, items.reduce((sum, item) => sum + item.ratio, 0));
      const naturalHeight = available / ratioSum;
      const rowHeight = Math.round(
        Math.min(isLast ? maxRowHeight - 10 : maxRowHeight, Math.max(minRowHeight, naturalHeight)),
      );

      const rawWidths = items.map((item) => Math.round(item.ratio * rowHeight));
      const rawSum = Math.max(1, rawWidths.reduce((sum, width) => sum + width, 0));
      const fillScale = available / rawSum;
      const missingUnits = Math.max(0, maxUnits - rowUnits);
      const allowFillByUnits = missingUnits <= 1;
      const fillUpperBound =
        missingUnits === 1
          ? isMobileSorted
            ? 1.02
            : 1.05
          : isMobileSorted
            ? 1.05
            : 1.1;

      const shouldFillRow =
        !isLast &&
        items.length >= (isMobileSorted ? 2 : 3) &&
        allowFillByUnits &&
        fillScale >= 0.9 &&
        fillScale <= fillUpperBound;

      const widths = shouldFillRow
        ? rawWidths.map((width) => Math.max(82, Math.round(width * fillScale)))
        : rawWidths.map((width) => Math.max(82, width));

      if (shouldFillRow) {
        let diff = available - widths.reduce((sum, width) => sum + width, 0);
        let guard = 0;
        while (diff !== 0 && guard < 1200 && widths.length > 0) {
          const idx = guard % widths.length;
          if (diff > 0) {
            widths[idx] += 1;
            diff -= 1;
          } else if (widths[idx] > 82) {
            widths[idx] -= 1;
            diff += 1;
          }
          guard += 1;
        }
      }

      return {
        height: rowHeight,
        justify: shouldFillRow && widths.length > 1 ? "between" : "center",
        items: items.map((item, idx) => ({
          index: item.index,
          photo: item.photo,
          cardWidth: widths[idx] ?? rawWidths[idx] ?? Math.round(item.ratio * rowHeight),
        })),
      };
    }

    const rows: SortedRow[] = [];
    let bucket: typeof normalized = [];
    let bucketUnits = 0;

    normalized.forEach((item) => {
      const wouldOverflowUnits = bucket.length >= minItems && bucketUnits + item.units > maxUnits;
      if (wouldOverflowUnits) {
        rows.push(buildRow(bucket, false, bucketUnits));
        bucket = [];
        bucketUnits = 0;
      }

      bucket.push(item);
      bucketUnits += item.units;
      if (bucket.length < minItems || bucketUnits < targetUnits) return;

      const available = Math.max(180, maxWidth - minGap * Math.max(0, bucket.length - 1));
      const ratioSum = bucket.reduce((sum, rowItem) => sum + rowItem.ratio, 0);
      const predictedHeight = available / Math.max(0.001, ratioSum);
      const shouldClose = predictedHeight <= targetHeight || bucket.length >= maxItems || bucketUnits >= maxUnits;

      if (shouldClose) {
        rows.push(buildRow(bucket, false, bucketUnits));
        bucket = [];
        bucketUnits = 0;
      }
    });

    if (bucket.length > 0) {
      if (rows.length > 0 && bucket.length < minItems) {
        const prev = rows[rows.length - 1];
        const movable = prev.items.pop();
        if (movable) {
          const movedRatio = movable.cardWidth / Math.max(1, prev.height);
          const movedUnits = resolveUnits(movedRatio);
          if (bucketUnits + movedUnits <= maxUnits) {
            bucket.unshift({
              index: movable.index,
              photo: movable.photo,
              ratio: movedRatio,
              units: movedUnits,
            });
            bucketUnits += movedUnits;
            const prevItems = prev.items.map((item) => {
              const ratio = item.cardWidth / Math.max(1, prev.height);
              return {
                index: item.index,
                photo: item.photo,
                ratio,
                units: resolveUnits(ratio),
              };
            });
            rows[rows.length - 1] = buildRow(prevItems, false, sumUnits(prevItems));
          } else {
            prev.items.push(movable);
          }
        }
      }
      rows.push(buildRow(bucket, true, bucketUnits));
    }

    return rows.filter((row) => row.items.length > 0);
  }, [hasActiveSort, visiblePhotos, containerWidth, sortedMinGap, isCoarsePointer, viewportLongSide, viewportShortSide]);
  const orderMap = useMemo(() => {
    const map = new Map<string, number>();
    visiblePhotos.forEach((photo, index) => {
      map.set(photo.id, index);
    });
    return map;
  }, [visiblePhotos]);

  useEffect(() => {
    setLoadedPhotos(photos);
    setNextCursor(initialNextCursor);
    if (showAutoLoadTimerRef.current) {
      clearTimeout(showAutoLoadTimerRef.current);
      showAutoLoadTimerRef.current = null;
    }
    if (hideAutoLoadTimerRef.current) {
      clearTimeout(hideAutoLoadTimerRef.current);
      hideAutoLoadTimerRef.current = null;
    }
    if (manualLoadTimerRef.current) {
      clearTimeout(manualLoadTimerRef.current);
      manualLoadTimerRef.current = null;
    }
    if (manualHideTimerRef.current) {
      clearTimeout(manualHideTimerRef.current);
      manualHideTimerRef.current = null;
    }
    if (guardShowTimerRef.current) {
      clearTimeout(guardShowTimerRef.current);
      guardShowTimerRef.current = null;
    }
    autoLoadBusyRef.current = false;
    setIsAutoLoading(false);
    setIsManualLoading(false);
    setActiveGuardPhotoId(null);
  }, [photos, initialNextCursor]);

  useEffect(() => {
    return () => {
      if (showAutoLoadTimerRef.current) {
        clearTimeout(showAutoLoadTimerRef.current);
        showAutoLoadTimerRef.current = null;
      }
      if (hideAutoLoadTimerRef.current) {
        clearTimeout(hideAutoLoadTimerRef.current);
        hideAutoLoadTimerRef.current = null;
      }
      if (manualLoadTimerRef.current) {
        clearTimeout(manualLoadTimerRef.current);
        manualLoadTimerRef.current = null;
      }
      if (manualHideTimerRef.current) {
        clearTimeout(manualHideTimerRef.current);
        manualHideTimerRef.current = null;
      }
      if (guardShowTimerRef.current) {
        clearTimeout(guardShowTimerRef.current);
        guardShowTimerRef.current = null;
      }
      autoLoadBusyRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (supportsHover) return;
    setActiveGuardPhotoId(null);
  }, [supportsHover]);

  if (loadedPhotos.length === 0) {
    return null;
  }

  const loadMore = () => {
    if (isManualLoading || !hasMore) return;
    setIsManualLoading(true);
    if (manualLoadTimerRef.current) {
      clearTimeout(manualLoadTimerRef.current);
    }
    if (manualHideTimerRef.current) {
      clearTimeout(manualHideTimerRef.current);
    }

    manualLoadTimerRef.current = setTimeout(() => {
      manualLoadTimerRef.current = null;
      void (async () => {
        try {
          await fetchCursorPage();
        } catch (error) {
          console.error(error);
        } finally {
          manualHideTimerRef.current = setTimeout(() => {
            setIsManualLoading(false);
            manualHideTimerRef.current = null;
          }, 380);
        }
      })();
    }, MANUAL_LOAD_SLEEP_MS);
  };

  const queueGuardReveal = (photoId: string) => {
    if (guardShowTimerRef.current) {
      clearTimeout(guardShowTimerRef.current);
      guardShowTimerRef.current = null;
    }
    guardShowTimerRef.current = setTimeout(() => {
      setActiveGuardPhotoId(photoId);
      guardShowTimerRef.current = null;
    }, 300);
  };

  const hideGuardReveal = (photoId?: string) => {
    if (guardShowTimerRef.current) {
      clearTimeout(guardShowTimerRef.current);
      guardShowTimerRef.current = null;
    }
    setActiveGuardPhotoId((current) => {
      if (!current) return current;
      if (photoId && current !== photoId) return current;
      return null;
    });
  };

  return (
    <section className="relative mb-8">
      {hasActiveSort ? (
        <div ref={containerRef} className="flex flex-col gap-3 md:gap-5">
          <LayoutGroup id="filtered-sorted-grid">
            {sortedRows.map((row, rowIndex) => (
              <motion.div
                key={`sorted-row-${rowIndex}`}
                layout={enableReorderAnimation ? "position" : false}
                className={`flex w-full items-stretch overflow-visible ${row.justify === "center" ? "justify-center" : "justify-between"}`}
                style={{ height: `${row.height}px`, columnGap: `${sortedMinGap}px` }}
              >
                {row.items.map((item) => {
                  const ratio = item.photo.width > 0 && item.photo.height > 0 ? item.photo.width / item.photo.height : 1;
                  const hoverScale = ratio < 0.9 ? 1.12 : ratio < 1.05 ? 1.1 : 1.08;
                  const isGuardVisible = supportsHover && activeGuardPhotoId === item.photo.id;
                  const labelScaleCompensation = Number((1 / hoverScale).toFixed(3));
                  return (
                    <motion.div
                      key={item.photo.id}
                      layout={enableReorderAnimation ? "position" : false}
                      whileHover={
                        !supportsHover
                          ? undefined
                          : {
                              scale: hoverScale,
                              zIndex: 50,
                              transition: { duration: 0.24, ease: [0.22, 0.8, 0.22, 1] },
                            }
                      }
                      onHoverStart={!supportsHover ? undefined : () => queueGuardReveal(item.photo.id)}
                      onHoverEnd={!supportsHover ? undefined : () => hideGuardReveal(item.photo.id)}
                      initial={enableReorderAnimation ? { opacity: 0 } : false}
                      animate={{ opacity: 1 }}
                      transition={
                        enableReorderAnimation
                          ? {
                              layout: layoutTransition,
                              opacity: { duration: isTabletViewport ? 0.18 : 0.24, ease: "easeOut" },
                            }
                          : shouldReduceMotion
                          ? { duration: 0.12 }
                          : { duration: 0 }
                      }
                      className="relative z-0 h-full transform-gpu will-change-transform"
                      style={{ width: `${item.cardWidth}px` }}
                    >
                      <Link
                        href={`/photo/${item.photo.id}${detailQuery}`}
                        className="group block h-full"
                        onMouseEnter={() => prefetchPhotoDetail(item.photo.id)}
                        onTouchStart={() => prefetchPhotoDetail(item.photo.id)}
                      >
                        <article
                          className={`photo-surface relative z-0 h-full w-full origin-center overflow-hidden rounded-xl border border-border/70 bg-transparent shadow-[0_18px_34px_-22px_rgba(0,0,0,0.45)] transition-shadow duration-500 ease-out ${
                            supportsHover ? "md:group-hover:shadow-[0_44px_76px_-28px_rgba(0,0,0,0.68)]" : ""
                          }`}
                          style={{ animationDelay: `${Math.min(item.index * 30, 300)}ms` }}
                        >
                          <div className="relative h-full w-full">
                            <PhotoGuard
                              className="h-full w-full"
                              forceVisible={isGuardVisible}
                              hoverOnlyReveal={supportsHover}
                              patternPreset="sparse"
                              showHoverBadge={false}
                            >
                              <Image
                                src={item.photo.src}
                                alt={item.photo.title}
                                fill
                                placeholder="empty"
                                className="block h-full w-full object-cover"
                                sizes="(max-width: 640px) 78vw, (max-width: 1024px) 48vw, (max-width: 1440px) 34vw, 28vw"
                              />
                            </PhotoGuard>
                            <div
                              className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent opacity-0 transition-opacity duration-400 ${
                                supportsHover ? "md:group-hover:opacity-100" : ""
                              }`}
                            />
                            <div
                              className={`pointer-events-none absolute left-3 top-3 rounded-md border border-black/12 bg-white/62 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] text-black/78 backdrop-blur-lg shadow-[0_6px_14px_-10px_rgba(0,0,0,0.28)] transition-opacity duration-220 ease-out dark:border-white/22 dark:bg-black/52 dark:text-white/94 dark:shadow-[0_10px_22px_-14px_rgba(0,0,0,0.78)] ${
                                isGuardVisible ? "opacity-100" : "opacity-0"
                              }`}
                              style={{ transform: `scale(${labelScaleCompensation})`, transformOrigin: "top left" }}
                            >
                              {item.photo.title}
                            </div>
                          </div>
                        </article>
                      </Link>
                    </motion.div>
                  );
                })}
              </motion.div>
            ))}
          </LayoutGroup>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="grid gap-3 md:gap-5"
          style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
        >
          <LayoutGroup id="filtered-masonry-grid">
            {columns.map((columnPhotos, columnIndex) => (
              <motion.div key={`column-${columnIndex}`} layout={enableReorderAnimation} className="flex flex-col gap-3 md:gap-5">
                {columnPhotos.map((photo) => {
                  const order = orderMap.get(photo.id) ?? 0;
                  return (
                    <motion.div
                      key={photo.id}
                      layout={enableReorderAnimation ? "position" : false}
                      initial={enableReorderAnimation ? { opacity: 0 } : false}
                      animate={{ opacity: 1 }}
                      transition={
                        enableReorderAnimation
                          ? {
                              layout: layoutTransition,
                              opacity: { duration: isTabletViewport ? 0.18 : 0.24, ease: "easeOut" },
                            }
                          : shouldReduceMotion
                          ? { duration: 0.12 }
                          : { duration: 0 }
                      }
                    >
                      <Link
                        href={`/photo/${photo.id}${detailQuery}`}
                        className="group block"
                        onMouseEnter={() => prefetchPhotoDetail(photo.id)}
                        onTouchStart={() => prefetchPhotoDetail(photo.id)}
                      >
                        <article
                          className={`photo-surface masonry-scroll-fade rounded-xl border border-border/70 bg-background shadow-[0_18px_34px_-22px_rgba(0,0,0,0.45)] transition-transform duration-500 ${
                            supportsHover ? "md:group-hover:-translate-y-1" : ""
                          }`}
                          style={{ animationDelay: `${Math.min(order * 30, 300)}ms` }}
                        >
                          <div className="relative">
                            <PhotoGuard showHoverBadge={false}>
                              <Image
                                src={photo.src}
                                alt={photo.title}
                                width={photo.width}
                                height={photo.height}
                                placeholder={photo.blurDataURL ? "blur" : "empty"}
                                blurDataURL={photo.blurDataURL}
                                className="block h-auto w-full object-cover"
                                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1440px) 33vw, 25vw"
                              />
                            </PhotoGuard>
                            <div
                              className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent opacity-0 transition-opacity duration-400 ${
                                supportsHover ? "md:group-hover:opacity-100" : ""
                              }`}
                            />
                            <div
                              className={`pointer-events-none absolute left-3 top-3 rounded-md border border-black/12 bg-white/62 px-2.5 py-1 text-[10px] uppercase tracking-[0.13em] text-black/78 opacity-0 backdrop-blur-lg shadow-[0_6px_14px_-10px_rgba(0,0,0,0.28)] transition-opacity duration-300 dark:border-white/22 dark:bg-black/52 dark:text-white/94 dark:shadow-[0_10px_22px_-14px_rgba(0,0,0,0.78)] ${
                                supportsHover ? "md:group-hover:opacity-100" : ""
                              }`}
                            >
                              {photo.title}
                            </div>
                          </div>
                        </article>
                      </Link>
                    </motion.div>
                  );
                })}
              </motion.div>
            ))}
          </LayoutGroup>
        </div>
      )}
      {hasMore ? (
        isDesktopLoadMode ? (
          <div className="mt-8 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={loadMore}
              disabled={isManualLoading}
              className="inline-flex h-10 items-center justify-center rounded-full border border-border px-5 font-mono text-[11px] uppercase tracking-[0.16em] text-foreground transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-75"
            >
              {isManualLoading ? (
                <span className="inline-flex items-center gap-2">
                  <span>Loading more frames</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current [animation-delay:240ms]" />
                  </span>
                </span>
              ) : (
                "Press to Load More"
              )}
            </button>
            {!isManualLoading ? (
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-foreground/75 dark:text-foreground/85">
                Click to reveal more frames
              </p>
            ) : null}
          </div>
        ) : containerWidth > 0 ? (
          <div className="mt-6 flex flex-col items-center gap-2">
            <div className="flex items-center justify-center gap-3">
              <span className="h-px w-10 bg-foreground/30 dark:bg-foreground/40" aria-hidden="true" />
              <p className="font-mono text-[11px] uppercase tracking-[0.15em] text-foreground/80 dark:text-foreground/90">
                {isAutoLoading ? "Loading more frames" : "Scroll to load more"}
              </p>
              <span className="h-px w-10 bg-foreground/30 dark:bg-foreground/40" aria-hidden="true" />
            </div>
            {isAutoLoading ? (
              <div className="inline-flex items-center gap-1 text-foreground/70 dark:text-foreground/85">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current [animation-delay:0ms]" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current [animation-delay:240ms]" />
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 text-foreground/70 dark:text-foreground/85">
                <span className="text-sm leading-none animate-bounce [animation-delay:0ms]">↓</span>
                <span className="text-sm leading-none animate-bounce [animation-delay:140ms]">↓</span>
              </div>
            )}
            <div ref={sentinelRef} className="h-16 w-full" />
          </div>
        ) : null
      ) : null}
      {!hasMore ? (
        <div className="mt-8 flex items-center justify-center gap-3">
          <span className="h-px w-12 bg-foreground/35 dark:bg-foreground/45" aria-hidden="true" />
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-foreground/85 dark:text-foreground/95">
            No more frames
          </p>
          <span className="h-px w-12 bg-foreground/35 dark:bg-foreground/45" aria-hidden="true" />
        </div>
      ) : null}
    </section>
  );
}
