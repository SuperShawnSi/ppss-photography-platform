"use client";

import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PhotoGuard } from "@/components/shared/PhotoGuard";
import { prefetchPhotoDetail } from "@/lib/client/photo-detail-cache";

export type ScatteredStackItem = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  categoryName?: string;
  href: string;
  positionClass: string;
  widthClass: string;
  delayClass: string;
  priority?: boolean;
};

type ActiveOverlay = {
  id: string;
  rect: { left: number; top: number; width: number; height: number };
  item: ScatteredStackItem;
};

type ScatteredStackProps = {
  items: ScatteredStackItem[];
  enableDevelopEffect?: boolean;
};

export function ScatteredStack({ items, enableDevelopEffect = true }: ScatteredStackProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay | null>(null);
  const [supportsHover, setSupportsHover] = useState(true);

  useEffect(() => {
    const media = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setSupportsHover(media.matches);
    sync();

    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", sync);
      return () => media.removeEventListener("change", sync);
    }

    media.addListener(sync);
    return () => media.removeListener(sync);
  }, []);

  function handleEnter(event: PointerEvent<HTMLElement>, item: ScatteredStackItem) {
    if (!supportsHover || event.pointerType === "touch") return;
    const container = containerRef.current;
    if (!container) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();

    setActiveOverlay({
      id: item.id,
      item,
      rect: {
        left: rect.left - containerRect.left,
        top: rect.top - containerRect.top,
        width: rect.width,
        height: rect.height,
      },
    });
  }

  function handleLeave(event: PointerEvent<HTMLElement>, itemId: string) {
    if (!supportsHover || event.pointerType === "touch") return;
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof HTMLElement && nextTarget.closest("[data-scatter-card='true']")) {
      return;
    }
    setActiveOverlay((current) => (current?.id === itemId ? null : current));
  }

  return (
    <div ref={containerRef} className="relative w-full min-h-[170vh] flex flex-col gap-24 lg:min-h-[148vh] lg:gap-0 lg:block xl:min-h-[170vh] pb-32 isolate">
      {items.map((item, index) => {
        const isActive = activeOverlay?.id === item.id;
        const shouldRevealMeta = isActive;
        const developStyle = {
          "--stitch-develop-delay": `${index * 90}ms`,
        } as CSSProperties;
        const interactiveScaleClass = supportsHover ? "" : "group-active:scale-[1.01]";
        const imageClassName = enableDevelopEffect
          ? `stitch-photo-reveal block h-auto w-full transition-transform duration-500 ${interactiveScaleClass}`
          : `block h-auto w-full transition-transform duration-500 ${interactiveScaleClass}`;
        return (
          <div
            key={item.id}
            className={`lg:absolute ${item.positionClass} ${item.widthClass} z-10 scroll-fade-up ${item.delayClass}`}
          >
            <figure
              data-scatter-card="true"
              className="relative group"
              style={developStyle}
              onPointerEnter={(event) => handleEnter(event, item)}
              onPointerLeave={(event) => handleLeave(event, item.id)}
            >
              <Link
                href={item.href}
                className="photo-surface relative block rounded-lg bg-slate-200 shadow-[0_14px_26px_-18px_rgba(0,0,0,0.36)] transition-transform duration-300 active:scale-[1.006] dark:bg-slate-800"
                onMouseEnter={() => prefetchPhotoDetail(item.id)}
                onTouchStart={() => prefetchPhotoDetail(item.id)}
              >
                <PhotoGuard forceVisible={shouldRevealMeta} showHoverBadge={false}>
                  <Image
                    src={item.src}
                    alt={item.title}
                    width={item.width}
                    height={item.height}
                    className={imageClassName}
                    placeholder={item.blurDataURL ? "blur" : "empty"}
                    blurDataURL={item.blurDataURL}
                    sizes="(max-width: 768px) 92vw, (max-width: 1024px) 62vw, (max-width: 1440px) 42vw, 34vw"
                    priority={Boolean(item.priority)}
                  />
                  {enableDevelopEffect ? <span className="stitch-photo-grain" /> : null}
                </PhotoGuard>
              </Link>
              <motion.figcaption
                className="absolute left-3 top-3 rounded-md border border-black/12 bg-white/62 px-2.5 py-1 text-[10px] text-black/78 font-medium tracking-[0.13em] uppercase backdrop-blur-lg shadow-[0_6px_14px_-10px_rgba(0,0,0,0.28)] dark:border-white/22 dark:bg-black/52 dark:text-white/94 dark:shadow-[0_10px_22px_-14px_rgba(0,0,0,0.78)] pointer-events-none"
                initial={{ opacity: 0, y: 2 }}
                animate={shouldRevealMeta ? { opacity: 1, y: 0 } : { opacity: 0, y: 2 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                {item.title}
              </motion.figcaption>
            </figure>
          </div>
        );
      })}

      <AnimatePresence mode="sync">
        {supportsHover && activeOverlay ? (
          <motion.div
            key={activeOverlay.id}
            className="hidden lg:block absolute pointer-events-none z-[120]"
            initial={{
              opacity: 0,
              y: -2,
              scale: 1.002,
            }}
            animate={{
              y: -5,
              scale: 1.05,
              opacity: 1,
            }}
            exit={{ opacity: 0 }}
            style={{
              left: activeOverlay.rect.left,
              top: activeOverlay.rect.top,
              width: activeOverlay.rect.width,
              height: activeOverlay.rect.height,
            }}
            transition={{
              y: { type: "spring", stiffness: 240, damping: 26, mass: 0.62 },
              scale: { type: "spring", stiffness: 240, damping: 26, mass: 0.62 },
              opacity: { duration: 0.12, ease: "easeOut" },
            }}
          >
            <Link
              href={activeOverlay.item.href}
              className="photo-surface block rounded-lg bg-slate-200 dark:bg-slate-800 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.58)]"
              onMouseEnter={() => prefetchPhotoDetail(activeOverlay.item.id)}
              onTouchStart={() => prefetchPhotoDetail(activeOverlay.item.id)}
            >
              <PhotoGuard forceVisible showHoverBadge={false}>
                <Image
                  src={activeOverlay.item.src}
                  alt={activeOverlay.item.title}
                  width={activeOverlay.item.width}
                  height={activeOverlay.item.height}
                  className="block h-auto w-full"
                  placeholder="empty"
                  sizes="(max-width: 768px) 92vw, (max-width: 1024px) 62vw, (max-width: 1440px) 42vw, 34vw"
                  priority={Boolean(activeOverlay.item.priority)}
                />
              </PhotoGuard>
            </Link>
            <div className="absolute left-3 top-3 rounded-md border border-black/12 bg-white/62 px-2.5 py-1 text-[10px] text-black/78 font-medium tracking-[0.13em] uppercase backdrop-blur-lg shadow-[0_6px_14px_-10px_rgba(0,0,0,0.28)] dark:border-white/22 dark:bg-black/52 dark:text-white/94 dark:shadow-[0_10px_22px_-14px_rgba(0,0,0,0.78)] pointer-events-none">
              {activeOverlay.item.title}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
