"use client";

import {
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { PhotoDetail, type PhotoDetailData } from "@/components/photo/PhotoDetail";
import { LoadingPill } from "@/components/shared/LoadingPill";
import { readPhotoDetailCache, writePhotoDetailCache } from "@/lib/client/photo-detail-cache";

type PhotoApiResponse = {
  id: string;
  title: string;
  description?: string | null;
  r2_key: string;
  blur_data_url?: string | null;
  width?: number | null;
  height?: number | null;
  make?: string | null;
  model?: string | null;
  lens?: string | null;
  focal_length?: string | null;
  aperture?: string | null;
  shutter_speed?: string | null;
  iso?: number | null;
  taken_at?: string | null;
  secure_r2_url?: string | null;
  secure_r2_expires_at?: string | null;
  location?: string | null;
  tags?: Array<{ id: string; name: string; slug: string }>;
  collections?: Array<{ id: string; name: string; slug: string }>;
};

type FilteredGalleryContext = {
  ids?: string[];
  query?: string;
  updatedAt?: number;
};

function normalizeGalleryQuery(raw: string) {
  const params = new URLSearchParams(raw);
  params.delete("from");
  params.delete("entrySource");
  return params.toString();
}

export default function PhotoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();
  const fromFilters = searchParams.get("from") === "filters";
  const rawEntrySource = searchParams.get("entrySource");
  const entrySource = rawEntrySource === "home" || rawEntrySource === "categories" ? rawEntrySource : null;
  const filterQuery = useMemo(() => {
    const params = new URLSearchParams(currentSearch);
    params.delete("from");
    params.delete("entrySource");
    return params.toString();
  }, [currentSearch]);
  const backHref = useMemo(() => {
    if (!fromFilters) {
      return "/";
    }
    const params = new URLSearchParams(filterQuery);
    if (entrySource) {
      params.set("from", entrySource);
    }
    const query = params.toString();
    return query ? `/?${query}` : "/";
  }, [entrySource, filterQuery, fromFilters]);

  const [photo, setPhoto] = useState<PhotoApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [heroImageReady, setHeroImageReady] = useState(false);
  const [adjacentIds, setAdjacentIds] = useState<{ prevId: string | null; nextId: string | null }>({
    prevId: null,
    nextId: null,
  });
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchGestureBlockedRef = useRef(false);
  const detailImageRetryRef = useRef<string | null>(null);

  const fetchPhotoDetail = useCallback(
    async (photoId: string) => {
      const response = await fetch(`/api/photos/${photoId}`, { cache: "no-store" });
      if (!response.ok) {
        return null;
      }
      return (await response.json()) as PhotoApiResponse;
    },
    [],
  );

  useEffect(() => {
    let mounted = true;
    setHeroImageReady(false);
    detailImageRetryRef.current = null;
    const cached = readPhotoDetailCache<PhotoApiResponse>(id);
    const cachedExpiresAt = cached?.secure_r2_expires_at ? new Date(cached.secure_r2_expires_at).getTime() : null;
    const isCachedSecureUrlFresh = !cachedExpiresAt || cachedExpiresAt > Date.now() + 15_000;
    if (cached && isCachedSecureUrlFresh) {
      setPhoto(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    async function load() {
      try {
        const payload = await fetchPhotoDetail(id);
        if (!payload) {
          if (mounted && !cached) {
            setPhoto(null);
          }
          return;
        }
        if (mounted) {
          setPhoto(payload);
          writePhotoDetailCache(id, payload);
        }
      } catch {
        if (mounted && !cached) {
          setPhoto(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => { mounted = false; };
  }, [fetchPhotoDetail, id]);

  const retryPhotoDetailImage = useCallback(async () => {
    if (detailImageRetryRef.current === id) return;
    detailImageRetryRef.current = id;

    try {
      const payload = await fetchPhotoDetail(id);
      if (!payload) return;
      setPhoto(payload);
      writePhotoDetailCache(id, payload);
    } catch {
      // Best effort retry for stale signed URLs.
    }
  }, [fetchPhotoDetail, id]);

  useEffect(() => {
    if (!fromFilters) {
      setAdjacentIds({ prevId: null, nextId: null });
      return;
    }

    try {
      const raw = sessionStorage.getItem("filtered-gallery-context");
      if (!raw) {
        setAdjacentIds({ prevId: null, nextId: null });
        return;
      }

      const parsed = JSON.parse(raw) as FilteredGalleryContext;
      const ids = Array.isArray(parsed.ids) ? parsed.ids.filter(Boolean) : [];
      if (ids.length === 0) {
        setAdjacentIds({ prevId: null, nextId: null });
        return;
      }

      const contextQuery = String(parsed.query ?? "");
      const sameQuery = normalizeGalleryQuery(contextQuery) === filterQuery;
      if (!sameQuery) {
        setAdjacentIds({ prevId: null, nextId: null });
        return;
      }

      const index = ids.indexOf(id);
      if (index === -1) {
        setAdjacentIds({ prevId: null, nextId: null });
        return;
      }

      setAdjacentIds({
        prevId: index > 0 ? ids[index - 1] : null,
        nextId: index < ids.length - 1 ? ids[index + 1] : null,
      });
    } catch {
      setAdjacentIds({ prevId: null, nextId: null });
    }
  }, [id, filterQuery, fromFilters]);

  const prevHref = useMemo(() => {
    if (!adjacentIds.prevId) return null;
    const params = new URLSearchParams(filterQuery);
    params.set("from", "filters");
    if (entrySource) {
      params.set("entrySource", entrySource);
    }
    const query = params.toString();
    return `/photo/${adjacentIds.prevId}${query ? `?${query}` : ""}`;
  }, [adjacentIds.prevId, entrySource, filterQuery]);

  const nextHref = useMemo(() => {
    if (!adjacentIds.nextId) return null;
    const params = new URLSearchParams(filterQuery);
    params.set("from", "filters");
    if (entrySource) {
      params.set("entrySource", entrySource);
    }
    const query = params.toString();
    return `/photo/${adjacentIds.nextId}${query ? `?${query}` : ""}`;
  }, [adjacentIds.nextId, entrySource, filterQuery]);

  useEffect(() => {
    router.prefetch(backHref);
    if (prevHref) router.prefetch(prevHref);
    if (nextHref) router.prefetch(nextHref);
  }, [backHref, nextHref, prevHref, router]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    const previousHtmlOverscrollY = html.style.overscrollBehaviorY;
    const previousBodyOverscrollY = body.style.overscrollBehaviorY;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehaviorY = "none";
    body.style.overscrollBehaviorY = "none";
    return () => {
      html.style.overflow = previousHtmlOverflow;
      body.style.overflow = previousBodyOverflow;
      html.style.overscrollBehaviorY = previousHtmlOverscrollY;
      body.style.overscrollBehaviorY = previousBodyOverscrollY;
    };
  }, []);

  const canNavigateWithinFiltered = fromFilters && (Boolean(prevHref) || Boolean(nextHref));

  const onTouchStart = useCallback(
    (event: ReactTouchEvent<HTMLElement>) => {
      if (!canNavigateWithinFiltered) return;
      if (event.touches.length !== 1) {
        touchStartRef.current = null;
        touchGestureBlockedRef.current = true;
        return;
      }
      const firstTouch = event.touches[0];
      if (!firstTouch) return;
      touchGestureBlockedRef.current = false;
      touchStartRef.current = { x: firstTouch.clientX, y: firstTouch.clientY };
    },
    [canNavigateWithinFiltered],
  );

  const onTouchMove = useCallback(
    (event: ReactTouchEvent<HTMLElement>) => {
      if (!canNavigateWithinFiltered) return;
      if (event.touches.length !== 1) {
        touchStartRef.current = null;
        touchGestureBlockedRef.current = true;
      }
    },
    [canNavigateWithinFiltered],
  );

  const onTouchEnd = useCallback(
    (event: ReactTouchEvent<HTMLElement>) => {
      if (!canNavigateWithinFiltered) return;
      if (touchGestureBlockedRef.current) {
        touchStartRef.current = null;
        if (event.touches.length === 0) {
          touchGestureBlockedRef.current = false;
        }
        return;
      }
      if (event.changedTouches.length !== 1 || event.touches.length !== 0) {
        touchStartRef.current = null;
        return;
      }
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start) return;

      const endTouch = event.changedTouches[0];
      if (!endTouch) return;

      const deltaX = endTouch.clientX - start.x;
      const deltaY = endTouch.clientY - start.y;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);
      const isHorizontalSwipe = absX >= 56 && absX > absY * 1.2;
      if (!isHorizontalSwipe) return;

      if (deltaX < 0 && nextHref) {
        router.push(nextHref);
        return;
      }

      if (deltaX > 0 && prevHref) {
        router.push(prevHref);
      }
    },
    [canNavigateWithinFiltered, nextHref, prevHref, router],
  );

  const viewModel: PhotoDetailData | null = useMemo(() => {
    if (!photo) return null;
    const publicDomain = process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN;
    const imageSrc = photo.secure_r2_url || (publicDomain ? `https://${publicDomain}/${photo.r2_key}` : "");
    return {
      id: photo.id,
      title: photo.title,
      description: photo.description ?? undefined,
      src: imageSrc,
      blurDataURL: photo.blur_data_url ?? undefined,
      width: photo.width ?? 1200,
      height: photo.height ?? 800,
      tags: photo.tags,
      collections: photo.collections,
      location: photo.location ?? undefined,
      exif: {
        make: photo.make ?? undefined,
        model: photo.model ?? undefined,
        lens: photo.lens ?? undefined,
        focalLength: photo.focal_length ?? undefined,
        aperture: photo.aperture ?? undefined,
        shutterSpeed: photo.shutter_speed ?? undefined,
        iso: photo.iso ?? undefined,
        takenAt: photo.taken_at ?? undefined,
      },
    };
  }, [photo]);

  const showDataLoading = loading && !viewModel;
  const showImageLoading = !loading && Boolean(viewModel) && !heroImageReady;
  const showFrameLoading = showDataLoading || showImageLoading;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      <Navbar />

      {showFrameLoading ? (
        <div className="pointer-events-none fixed inset-0 z-[95] flex items-center justify-center bg-background">
          <LoadingPill label="Developing the frame ..." />
        </div>
      ) : null}

      <Link
        href={backHref}
        className="group fixed left-6 top-24 z-[120] inline-flex h-8 items-center gap-1.5 rounded-full border border-border/80 bg-background/86 px-3 text-[10px] font-mono uppercase tracking-[0.14em] text-text-soft shadow-[0_10px_22px_-16px_rgba(0,0,0,0.42)] backdrop-blur-md transition-colors hover:bg-foreground hover:text-background md:left-12 lg:left-20 sm:text-[11px] sm:tracking-[0.16em]"
      >
        <span className="material-symbols-outlined text-[14px] leading-none transition-transform duration-300 group-hover:-translate-x-0.5">arrow_back</span>
        <span>Back</span>
      </Link>

      {fromFilters ? (
        <div className="pointer-events-none fixed inset-y-0 left-0 right-0 z-[118] hidden lg:block">
          {prevHref ? (
            <Link
              href={prevHref}
              aria-label="Previous filtered photo"
              className="pointer-events-auto absolute left-6 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border/80 bg-background/86 text-text-soft shadow-[0_10px_22px_-16px_rgba(0,0,0,0.42)] backdrop-blur-md transition-all duration-150 hover:-translate-x-0.5 hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none md:left-10 lg:left-16 xl:left-24"
            >
              <span className="material-symbols-outlined text-[26px] leading-none">chevron_left</span>
            </Link>
          ) : null}
          {nextHref ? (
            <Link
              href={nextHref}
              aria-label="Next filtered photo"
              className="pointer-events-auto absolute right-6 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border/80 bg-background/86 text-text-soft shadow-[0_10px_22px_-16px_rgba(0,0,0,0.42)] backdrop-blur-md transition-all duration-150 hover:translate-x-0.5 hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none md:right-10 lg:right-16 xl:right-24"
            >
              <span className="material-symbols-outlined text-[26px] leading-none">chevron_right</span>
            </Link>
          ) : null}
        </div>
      ) : null}

      {fromFilters && (prevHref || nextHref) ? (
        <div className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-1/2 z-[118] -translate-x-1/2 lg:hidden">
          <div className="pointer-events-auto inline-flex items-center gap-2">
            {prevHref ? (
              <Link
                href={prevHref}
                aria-label="Previous filtered photo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-background/86 text-text-soft shadow-[0_10px_22px_-16px_rgba(0,0,0,0.42)] backdrop-blur-md transition-all duration-150 active:scale-90 active:bg-foreground/10 active:text-foreground"
              >
                <span className="material-symbols-outlined text-[16px] leading-none">chevron_left</span>
              </Link>
            ) : null}
            <span className="inline-flex h-8 items-center rounded-full border border-border/80 bg-background/86 px-3 font-mono text-[9px] uppercase tracking-[0.18em] text-text-soft shadow-[0_10px_22px_-16px_rgba(0,0,0,0.42)] backdrop-blur-md">
              Swipe
            </span>
            {nextHref ? (
              <Link
                href={nextHref}
                aria-label="Next filtered photo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border/80 bg-background/86 text-text-soft shadow-[0_10px_22px_-16px_rgba(0,0,0,0.42)] backdrop-blur-md transition-all duration-150 active:scale-90 active:bg-foreground/10 active:text-foreground"
              >
                <span className="material-symbols-outlined text-[16px] leading-none">chevron_right</span>
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <main
        ref={mainScrollRef}
        className="detail-scroll-pane mx-auto flex h-full w-full max-w-[1600px] flex-1 flex-col overflow-y-auto overscroll-y-contain bg-background px-6 pb-24 pt-0 md:px-12 lg:px-20 [-webkit-overflow-scrolling:touch]"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >

        {!loading && !showFrameLoading && !viewModel ? (
          <div className="flex flex-col items-center justify-center py-20">
            <p className="font-serif italic text-xl text-text-soft">This frame has been lost to time.</p>
            <Link href="/" className="mt-4 underline decoration-primary/30 underline-offset-4">Return Home</Link>
          </div>
        ) : null}

        {viewModel ? (
          <PhotoDetail
            photo={viewModel}
            onHeroImageReady={() => setHeroImageReady(true)}
            onHeroImageError={() => {
              void retryPhotoDetailImage();
            }}
            isRevealed={!showFrameLoading}
            scrollContainerRef={mainScrollRef}
          />
        ) : null}

        <footer className="mt-8 w-full border-t border-border px-6 py-12 md:mt-10">
          <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-4 md:flex-row md:items-center">
            <p className="text-text-soft whitespace-nowrap text-center text-[9px] font-bold uppercase tracking-[0.08em] md:text-left md:text-[10px] md:tracking-widest">
              © {new Date().getFullYear()} Shaowen Si (Shawn). All rights reserved.
            </p>
            <p className="font-mono text-text-soft whitespace-nowrap text-center text-[9px] uppercase tracking-[0.08em] md:text-left md:text-[10px] md:tracking-[0.3em]">
              MULTI-FOCAL EXPLORATION // DETAIL VIEW
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}
