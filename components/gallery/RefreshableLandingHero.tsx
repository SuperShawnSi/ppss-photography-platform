"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { prefetchPhotoDetail } from "@/lib/client/photo-detail-cache";
import { PhotoGuard } from "@/components/shared/PhotoGuard";

type LandingPhoto = {
  id: string;
  title: string;
  src: string;
  width: number;
  height: number;
};

const LANDING_STACK_LAYOUTS = [
  "left-[14%] top-[20%] w-[72%] md:top-[24%] md:w-[68%] lg:top-[20%] lg:w-[72%] xl:left-[18%] xl:top-[22%] xl:w-[64%] z-10",
  "left-[2%] top-[45%] w-[38%] -rotate-[2.4deg] md:top-[40%] md:w-[40%] lg:top-[45%] lg:w-[38%] xl:left-[1%] xl:top-[45%] xl:w-[35%] z-20",
  "left-[23%] top-[53%] w-[36%] rotate-[1.2deg] md:top-[48%] md:w-[38%] lg:top-[53%] lg:w-[36%] xl:left-[23%] xl:top-[53%] xl:w-[33%] z-30",
  "right-[23%] top-[53%] w-[36%] -rotate-[1.2deg] md:top-[48%] md:w-[38%] lg:top-[53%] lg:w-[36%] xl:right-[22%] xl:top-[53%] xl:w-[33%] z-40",
  "right-[2%] top-[45%] w-[38%] rotate-[2.4deg] md:top-[40%] md:w-[40%] lg:top-[45%] lg:w-[38%] xl:right-[1%] xl:top-[45%] xl:w-[35%] z-50",
] as const;

const IPAD_PORTRAIT_STACK_LAYOUTS = [
  "left-[15%] top-[18%] w-[68%] z-10",
  "left-[2%] top-[35%] w-[41%] -rotate-[2.4deg] z-20",
  "left-[23%] top-[42%] w-[39%] rotate-[1.2deg] z-30",
  "right-[23%] top-[42%] w-[39%] -rotate-[1.2deg] z-40",
  "right-[2%] top-[35%] w-[41%] rotate-[2.4deg] z-50",
] as const;

function shuffle<T>(list: T[]): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function getLandscapePhotos(photos: LandingPhoto[]) {
  return photos.filter((photo) => photo.width >= photo.height);
}

function pickInitialHeroPhotos(photos: LandingPhoto[]): LandingPhoto[] {
  return getLandscapePhotos(photos).slice(0, 5);
}

function pickRandomHeroPhotos(photos: LandingPhoto[]): LandingPhoto[] {
  return shuffle(getLandscapePhotos(photos)).slice(0, 5);
}

function LandingHeroScene({
  photos,
  summaryLabel,
  revision,
}: {
  photos: LandingPhoto[];
  summaryLabel: string;
  revision: number;
}) {
  const [isIpadPortraitHeroMode, setIsIpadPortraitHeroMode] = useState(false);
  const [isDesktopHoverMode, setIsDesktopHoverMode] = useState(false);
  const [activeHoverPhotoId, setActiveHoverPhotoId] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const syncViewportMode = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const isPortrait = height > width;
      const isIpadPortraitLike = isPortrait && width >= 980 && width <= 1100;
      setIsIpadPortraitHeroMode(isIpadPortraitLike);

      const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
      setIsDesktopHoverMode(canHover && width >= 1024);
    };

    syncViewportMode();
    window.addEventListener("resize", syncViewportMode);
    window.addEventListener("orientationchange", syncViewportMode);
    return () => {
      window.removeEventListener("resize", syncViewportMode);
      window.removeEventListener("orientationchange", syncViewportMode);
    };
  }, []);

  if (photos.length === 0) {
    return null;
  }

  const activeLayouts = isIpadPortraitHeroMode ? IPAD_PORTRAIT_STACK_LAYOUTS : LANDING_STACK_LAYOUTS;
  const heroContainerClassName = isIpadPortraitHeroMode
    ? "relative h-[640px]"
    : "relative h-[420px] sm:h-[500px] md:h-[560px] lg:h-[clamp(560px,58vw,620px)] xl:h-[640px]";

  return (
    <section className="mb-20 md:mb-24 animate-fade-up">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-end">
        <div className="max-w-2xl">
          <p className="text-[10px] font-mono uppercase tracking-[0.34em] text-text-soft transition-colors duration-200">Visual Field Journal</p>
          <h1 className="mt-5 text-4xl font-light italic tracking-tight text-foreground transition-colors duration-200 md:text-6xl">
            A Cinematic Walk
            <br />
            Through Light & Quiet
          </h1>
          <p className="mt-7 max-w-xl text-lg font-light leading-relaxed text-text-soft transition-colors duration-200 md:text-xl">
            Selected stills from ongoing travels and daily observations. Each frame in this archive remains
            intentionally minimal, so the atmosphere leads before the interface.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/categories"
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.24em] text-foreground transition-colors hover:bg-foreground hover:text-background"
            >
              Explore Archive
              <span className="material-symbols-outlined text-[16px] leading-none">arrow_forward</span>
            </Link>
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-text-soft transition-colors duration-200">
              {summaryLabel}
            </span>
          </div>
        </div>

        <div className={heroContainerClassName}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`hero-scene-${revision}`}
              className="absolute inset-0"
              initial={{ opacity: 0, y: 12, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 1.008 }}
              transition={{ duration: shouldReduceMotion ? 0.16 : 0.34, ease: [0.22, 0.8, 0.22, 1] }}
            >
              {photos.map((photo, index) => (
                <motion.div
                  key={`hero-${photo.id}`}
                  className={`absolute ${activeLayouts[index] ?? activeLayouts[activeLayouts.length - 1]}`}
                  whileHover={
                    isDesktopHoverMode
                      ? {
                          y: -6,
                          scale: 1.03,
                          zIndex: 80,
                          transition: shouldReduceMotion
                            ? { duration: 0.12 }
                            : { duration: 0.26, ease: [0.22, 0.8, 0.22, 1] },
                        }
                      : undefined
                  }
                  onHoverStart={isDesktopHoverMode ? () => setActiveHoverPhotoId(photo.id) : undefined}
                  onHoverEnd={
                    isDesktopHoverMode
                      ? () => setActiveHoverPhotoId((current) => (current === photo.id ? null : current))
                      : undefined
                  }
                >
                  <Link
                    href={`/photo/${photo.id}`}
                    className="photo-surface group relative block rounded-xl border border-border/80 bg-transparent shadow-[0_24px_46px_-28px_rgba(0,0,0,0.5)] transition-[border-color,box-shadow] duration-400 active:scale-[1.008] md:group-hover:border-border md:group-hover:shadow-[0_44px_76px_-28px_rgba(0,0,0,0.68)]"
                    onMouseEnter={() => prefetchPhotoDetail(photo.id)}
                    onTouchStart={() => prefetchPhotoDetail(photo.id)}
                  >
                    <div className="relative aspect-[16/10] w-full">
                      <PhotoGuard
                        className="h-full w-full"
                        forceVisible={activeHoverPhotoId === photo.id}
                        hoverOnlyReveal
                        patternPreset="sparse"
                        showHoverBadge={false}
                      >
                        <Image
                          src={photo.src}
                          alt={photo.title}
                          fill
                          sizes="(max-width: 1024px) 50vw, 28vw"
                          className="object-cover transition-[filter] duration-500 ease-out md:group-hover:brightness-105"
                          priority
                          placeholder="empty"
                        />
                      </PhotoGuard>
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/12 to-transparent opacity-0 transition-opacity duration-400 md:group-hover:opacity-100" />
                    </div>
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export function RefreshableLandingHero({
  photos,
  summaryLabel,
  managedByParent = false,
  refreshToken = 0,
}: {
  photos: LandingPhoto[];
  summaryLabel: string;
  managedByParent?: boolean;
  refreshToken?: number;
}) {
  if (managedByParent) {
    return <LandingHeroScene photos={photos} summaryLabel={summaryLabel} revision={refreshToken} />;
  }

  const sourceSignature = photos.map((photo) => photo.id).join("|");
  return <UnmanagedLandingHero key={sourceSignature} photos={photos} summaryLabel={summaryLabel} />;
}

function UnmanagedLandingHero({
  photos,
  summaryLabel,
}: {
  photos: LandingPhoto[];
  summaryLabel: string;
}) {
  const [heroPhotos, setHeroPhotos] = useState<LandingPhoto[]>(() => pickInitialHeroPhotos(photos));
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(() => {
    setHeroPhotos(pickRandomHeroPhotos(photos));
    setRevision((value) => value + 1);
  }, [photos]);

  useEffect(() => {
    function onRefresh() {
      refresh();
    }

    window.addEventListener("home-gallery-refresh", onRefresh);
    return () => {
      window.removeEventListener("home-gallery-refresh", onRefresh);
    };
  }, [refresh]);

  return <LandingHeroScene photos={heroPhotos} summaryLabel={summaryLabel} revision={revision} />;
}
