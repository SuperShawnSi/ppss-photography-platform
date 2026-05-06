"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { PhotoGuard } from "../shared/PhotoGuard";

export type PhotoDetailData = {
  id: string;
  title: string;
  description?: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  tags?: Array<{ id: string; name: string; slug: string }>;
  collections?: Array<{ id: string; name: string; slug: string }>;
  location?: string;
  exif: {
    make?: string;
    model?: string;
    lens?: string;
    focalLength?: string;
    aperture?: string;
    shutterSpeed?: string;
    iso?: number;
    takenAt?: string;
  };
};

type PhotoDetailProps = {
  photo: PhotoDetailData;
  onHeroImageReady?: () => void;
  onHeroImageError?: () => void;
  isRevealed?: boolean;
  scrollContainerRef?: RefObject<HTMLElement | null>;
};

function formatAperture(aperture?: string) {
  if (!aperture) return "—";
  const cleaned = aperture.trim().replace(/^f\//i, "");
  return cleaned ? `f/${cleaned}` : "—";
}

function formatFocalLength(focalLength?: string) {
  if (!focalLength) return undefined;
  const numeric = Number.parseFloat(focalLength.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(numeric)) {
    return focalLength.trim().replace(/\s*mm$/i, "") || undefined;
  }
  return String(Math.round(numeric));
}

function formatShutterSpeed(shutterSpeed?: string) {
  if (!shutterSpeed) return "—";
  const cleaned = shutterSpeed.trim().replace(/s$/i, "");

  if (cleaned.includes("/")) {
    return `${cleaned}s`;
  }

  const numeric = Number.parseFloat(cleaned);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return shutterSpeed.trim();
  }

  if (numeric >= 1) {
    return `${Math.round(numeric)}s`;
  }

  return `1/${Math.round(1 / numeric)}s`;
}

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export function PhotoDetail({
  photo,
  onHeroImageReady,
  onHeroImageError,
  isRevealed = true,
  scrollContainerRef,
}: PhotoDetailProps) {
  const focalLengthLabel = formatFocalLength(photo.exif.focalLength);
  const panelAnchorRef = useRef<HTMLDivElement | null>(null);
  const stableViewportHeightRef = useRef(0);
  const previousProgressRef = useRef(0);
  const imageReadyNotifiedRef = useRef(false);
  const [isTouchLikeDevice, setIsTouchLikeDevice] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const fadeProgress = useMotionValue(0);

  useEffect(() => {
    const coarseMedia = window.matchMedia("(pointer: coarse)");
    const hoverNoneMedia = window.matchMedia("(hover: none)");
    const sync = () =>
      setIsTouchLikeDevice(coarseMedia.matches || hoverNoneMedia.matches || navigator.maxTouchPoints > 0);
    sync();

    if (typeof coarseMedia.addEventListener === "function" && typeof hoverNoneMedia.addEventListener === "function") {
      coarseMedia.addEventListener("change", sync);
      hoverNoneMedia.addEventListener("change", sync);
      return () => {
        coarseMedia.removeEventListener("change", sync);
        hoverNoneMedia.removeEventListener("change", sync);
      };
    }

    coarseMedia.addListener(sync);
    hoverNoneMedia.addListener(sync);
    return () => {
      coarseMedia.removeListener(sync);
      hoverNoneMedia.removeListener(sync);
    };
  }, []);

  useEffect(() => {
    if (!isTouchLikeDevice) {
      stableViewportHeightRef.current = 0;
      return;
    }

    const syncStableViewportHeight = () => {
      stableViewportHeightRef.current = Math.max(document.documentElement.clientHeight, window.innerHeight);
    };

    syncStableViewportHeight();
    window.addEventListener("orientationchange", syncStableViewportHeight);
    return () => window.removeEventListener("orientationchange", syncStableViewportHeight);
  }, [isTouchLikeDevice]);

  const smoothedFadeProgress = useSpring(fadeProgress, {
    damping: prefersReducedMotion || isTouchLikeDevice ? 80 : 30,
    stiffness: prefersReducedMotion || isTouchLikeDevice ? 900 : 280,
    mass: 0.22,
  });
  const animationProgress = isTouchLikeDevice ? fadeProgress : smoothedFadeProgress;
  const imageOpacity = useTransform(animationProgress, [0, 1], [1, 0]);
  const panelOpacity = useTransform(animationProgress, [0, 1], [0.22, 1]);
  const panelLift = useTransform(animationProgress, [0, 1], [isTouchLikeDevice ? 0 : 34, 0]);

  useEffect(() => {
    imageReadyNotifiedRef.current = false;
  }, [photo.id]);

  const notifyHeroImageReady = () => {
    if (imageReadyNotifiedRef.current) return;
    imageReadyNotifiedRef.current = true;
    onHeroImageReady?.();
  };

  useEffect(() => {
    let rafId = 0;
    const scrollContainer = scrollContainerRef?.current ?? null;

    function updateProgress() {
      const panel = panelAnchorRef.current;
      if (!panel) return;

      const viewportHeight = scrollContainer
        ? scrollContainer.clientHeight
        : isTouchLikeDevice
          ? (stableViewportHeightRef.current || Math.max(document.documentElement.clientHeight, window.innerHeight))
          : window.innerHeight;
      const maxScroll = scrollContainer
        ? Math.max(0, scrollContainer.scrollHeight - viewportHeight)
        : Math.max(0, document.documentElement.scrollHeight - viewportHeight);
      const rawScrollTop = scrollContainer ? scrollContainer.scrollTop : window.scrollY;
      const scrollTop = clamp(rawScrollTop, 0, maxScroll);

      const rect = panel.getBoundingClientRect();
      const viewportCenter = viewportHeight / 2;
      // Align attention handoff: when details approach center, image reaches full transparency.
      const infoAnchor = rect.top + Math.min(170, rect.height * 0.28);
      const delta = infoAnchor - viewportCenter - viewportHeight * 0.08;
      const fadeDistance = viewportHeight * 0.34;
      const nextImageOpacity = clamp(delta / fadeDistance);
      let nextProgress = 1 - nextImageOpacity;

      // Touch devices can emit dense inertial scroll updates; quantize tiny deltas to avoid visible jitter.
      if (isTouchLikeDevice) {
        if (scrollTop <= 2) nextProgress = 0;
        else if (maxScroll - scrollTop <= 2) nextProgress = 1;
        else nextProgress = Math.round(nextProgress * 180) / 180;

        if (nextProgress > 0.985) nextProgress = 1;
        else if (nextProgress < 0.015) nextProgress = 0;
        if (Math.abs(nextProgress - previousProgressRef.current) < 0.014) {
          return;
        }
      }

      previousProgressRef.current = nextProgress;
      fadeProgress.set(nextProgress);
    }

    function onViewportChange() {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateProgress();
      });
    }

    onViewportChange();
    if (scrollContainer) {
      scrollContainer.addEventListener("scroll", onViewportChange, { passive: true });
    } else {
      window.addEventListener("scroll", onViewportChange, { passive: true });
    }
    if (isTouchLikeDevice) {
      window.addEventListener("orientationchange", onViewportChange);
    } else {
      window.addEventListener("resize", onViewportChange);
    }

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (scrollContainer) {
        scrollContainer.removeEventListener("scroll", onViewportChange);
      } else {
        window.removeEventListener("scroll", onViewportChange);
      }
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("orientationchange", onViewportChange);
    };
  }, [fadeProgress, isTouchLikeDevice, scrollContainerRef]);

  return (
    <div
      data-testid="photo-detail-scene"
      className={`relative mx-auto flex w-full max-w-5xl flex-col items-center pb-[14vh] pt-24 transition-opacity duration-200 md:pb-[16vh] ${
        isRevealed ? "animate-fade-up opacity-100" : "pointer-events-none opacity-0"
      }`}
      aria-hidden={isRevealed ? undefined : true}
    >
      <div className="sticky top-24 z-0 flex h-[calc(100svh-6rem)] w-full items-center justify-center md:h-[calc(100dvh-6rem)]">
        <motion.div
          className="relative w-full overflow-hidden bg-transparent will-change-transform will-change-opacity"
          style={{ opacity: imageOpacity }}
        >
          <div className="mx-auto w-fit rounded-xl bg-[linear-gradient(180deg,rgba(255,255,255,0.65)_0%,rgba(17,25,33,0.2)_100%)] p-[1.5px] shadow-[0_24px_56px_-30px_rgba(0,0,0,0.55)] dark:bg-[linear-gradient(180deg,rgba(148,163,184,0.32)_0%,rgba(15,23,42,0.6)_100%)]">
            <PhotoGuard className="photo-surface w-fit rounded-[10px]" densityProfile="detail" adaptiveWatermarkSizing>
              <Image
                src={photo.src}
                alt={photo.title}
                width={photo.width}
                height={photo.height}
                className="mx-auto block h-auto max-h-[78svh] w-auto rounded-[10px] object-contain md:max-h-[82dvh]"
                placeholder={photo.blurDataURL ? "blur" : "empty"}
                blurDataURL={photo.blurDataURL}
                onLoad={notifyHeroImageReady}
                onError={() => {
                  notifyHeroImageReady();
                  onHeroImageError?.();
                }}
                priority
              />
            </PhotoGuard>
          </div>
        </motion.div>
      </div>

      <div ref={panelAnchorRef} className="relative z-10 mt-[16vh] w-full">
        <motion.div
          className="w-full rounded-2xl border border-border bg-background/95 px-5 pt-8 pb-8 backdrop-blur-sm will-change-transform will-change-opacity md:px-8"
          style={{ opacity: panelOpacity, y: panelLift }}
        >
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:gap-10">
          <div className="md:col-span-6 md:border-r md:border-border md:pr-8 flex flex-col justify-center items-center text-center">
            <h1 className="font-serif text-3xl md:text-4xl text-foreground mb-4 italic tracking-tight">{photo.title}</h1>
            {photo.description && (
              <p className="font-serif text-lg md:text-xl leading-relaxed text-text-soft italic max-w-md">
                &quot;{photo.description}&quot;
              </p>
            )}
          </div>

          <div className="md:col-span-6 flex flex-col justify-start md:pl-8">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-y-5 gap-x-4 sm:gap-x-8">
              <div className="flex flex-col min-w-0 col-span-1 sm:col-span-2 order-1 sm:order-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">Camera</span>
                <span className="font-mono text-xs text-foreground">{photo.exif.model || photo.exif.make || "—"}</span>
              </div>
              <div className="flex flex-col min-w-0 col-span-2 sm:col-span-3 order-3 sm:order-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">Lens</span>
                <span className="font-mono text-xs text-foreground break-words whitespace-normal">{photo.exif.lens || "—"}</span>
              </div>
              <div className="flex flex-col min-w-0 col-span-1 sm:col-span-1 order-2 sm:order-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">Focal</span>
                <span className="font-mono text-xs text-foreground">{focalLengthLabel ? `${focalLengthLabel}mm` : "—"}</span>
              </div>

              <div className="flex flex-col col-span-1 sm:col-span-3 pt-4 border-t border-border mt-1 order-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">Date Captured</span>
                <span className="font-mono text-xs text-foreground">
                  {photo.exif.takenAt
                    ? new Date(photo.exif.takenAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })
                    : "—"}
                </span>
              </div>
              <div className="flex flex-col col-span-1 sm:col-span-3 pt-4 border-t border-border mt-1 order-5">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">Location</span>
                <span className="font-mono text-xs text-foreground">{photo.location || "—"}</span>
              </div>

              <div className="col-span-2 sm:col-span-6 grid grid-cols-3 gap-x-4 sm:gap-x-6 pt-4 border-t border-border mt-1 order-6">
                <div className="flex flex-col">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">Aperture</span>
                  <span className="font-mono text-xs text-foreground">{formatAperture(photo.exif.aperture)}</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">Shutter</span>
                  <span className="font-mono text-xs text-foreground">{formatShutterSpeed(photo.exif.shutterSpeed)}</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-2">ISO</span>
                  <span className="font-mono text-xs text-foreground">{photo.exif.iso ?? "—"}</span>
                </div>
              </div>

              <div className="flex flex-col col-span-2 sm:col-span-6 pt-4 border-t border-border mt-1 min-h-[68px] order-7">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-3">收录于</span>
                {photo.collections && photo.collections.length > 0 ? (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {photo.collections.map((collection) => (
                      <Link
                        key={collection.id}
                        href={`/?category=${encodeURIComponent(collection.slug)}`}
                        className="text-[10px] font-mono uppercase tracking-widest rounded border px-2 py-1 transition-colors text-foreground bg-foreground/5 border-border hover:bg-foreground hover:text-background"
                      >
                        {collection.name}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <span className="font-mono text-xs text-text-soft/70 mb-2">—</span>
                )}
              </div>

              <div className="flex flex-col col-span-2 sm:col-span-6 pt-4 border-t border-border mt-1 min-h-[68px] order-8">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-text-soft opacity-60 mb-3">Tags</span>
                {photo.tags && photo.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {photo.tags.map((tag) => (
                      <Link
                        key={tag.id}
                        href={`/?tag=${encodeURIComponent(tag.slug)}`}
                        className="text-[10px] font-mono uppercase tracking-widest rounded border px-2 py-1 transition-colors text-foreground bg-foreground/5 border-border hover:bg-foreground hover:text-background"
                      >
                        #{tag.name}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <span className="font-mono text-xs text-text-soft/70">—</span>
                )}
              </div>
            </div>
          </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
