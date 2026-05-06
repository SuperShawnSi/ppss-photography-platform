"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ScatteredStack, type ScatteredStackItem } from "@/components/gallery/ScatteredStack";
import { emitSiteEvent } from "@/lib/client/site-events";

type GalleryPhoto = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  category_name?: string;
};

const MAX_VISIBLE_COLLECTIONS = 6;

type CollectionPreview = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
  createdAt: string;
};

export type CollectionPileItem = {
  id: string;
  name: string;
  slug: string;
  photoCount: number;
  previews: CollectionPreview[];
};

const MAX_STACK_ITEMS = 8;

const SCATTER_BASE_POSITIONS = [
  "lg:top-[1%] lg:left-[8%] xl:top-[0%] xl:left-[10%]",
  "lg:top-[7%] lg:right-[6%] xl:top-[8%] xl:right-[8%]",
  "lg:top-[14%] lg:left-[1%] xl:top-[16%] xl:left-[2%]",
  "lg:top-[22%] lg:left-[28%] xl:top-[25%] xl:left-[31%]",
  "lg:top-[31%] lg:right-[4%] xl:top-[36%] xl:right-[5%]",
  "lg:top-[40%] lg:left-[14%] xl:top-[46%] xl:left-[16%]",
  "lg:top-[49%] lg:right-[16%] xl:top-[55%] xl:right-[18%]",
  "lg:top-[56%] lg:left-[5%] xl:top-[60%] xl:left-[6%]",
  "lg:top-[62%] lg:right-[8%] xl:top-[65%] xl:right-[10%]",
];

const LANDSCAPE_WIDTHS = [
  "lg:w-[49%] xl:w-[42%]",
  "lg:w-[51%] xl:w-[44%]",
  "lg:w-[50%] xl:w-[43%]",
  "lg:w-[53%] xl:w-[46%]",
  "lg:w-[51%] xl:w-[44%]",
  "lg:w-[52%] xl:w-[45%]",
  "lg:w-[49%] xl:w-[42%]",
  "lg:w-[50%] xl:w-[43%]",
  "lg:w-[51%] xl:w-[44%]",
];
const PORTRAIT_WIDTHS = [
  "lg:w-[30%] xl:w-[23%]",
  "lg:w-[31%] xl:w-[24%]",
  "lg:w-[32%] xl:w-[25%]",
  "lg:w-[31%] xl:w-[24%]",
  "lg:w-[30%] xl:w-[23%]",
  "lg:w-[32%] xl:w-[25%]",
  "lg:w-[31%] xl:w-[24%]",
  "lg:w-[30%] xl:w-[23%]",
  "lg:w-[31%] xl:w-[24%]",
];
const ANIMATION_DELAYS = ["delay-100", "delay-200", "delay-300", "delay-400", "delay-500", "delay-100", "delay-200", "delay-300", "delay-400"];

function shuffle<T>(list: T[]) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function buildItems(photos: GalleryPhoto[], randomize: boolean): ScatteredStackItem[] {
  const count = Math.min(MAX_STACK_ITEMS, photos.length);
  const pickedPhotos = randomize ? shuffle(photos).slice(0, count) : photos.slice(0, count);
  const positions = randomize ? shuffle(SCATTER_BASE_POSITIONS).slice(0, count) : SCATTER_BASE_POSITIONS.slice(0, count);
  const landscapeWidths = randomize ? shuffle(LANDSCAPE_WIDTHS).slice(0, count) : LANDSCAPE_WIDTHS.slice(0, count);
  const portraitWidths = randomize ? shuffle(PORTRAIT_WIDTHS).slice(0, count) : PORTRAIT_WIDTHS.slice(0, count);
  const delays = randomize ? shuffle(ANIMATION_DELAYS).slice(0, count) : ANIMATION_DELAYS.slice(0, count);

  return pickedPhotos.map((photo, index) => {
    const isPortrait = photo.height > photo.width;
    return {
      id: photo.id,
      title: photo.title,
      src: photo.src,
      blurDataURL: photo.blurDataURL,
      width: photo.width,
      height: photo.height,
      categoryName: photo.category_name,
      href: `/photo/${photo.id}`,
      positionClass: positions[index] ?? SCATTER_BASE_POSITIONS[index % SCATTER_BASE_POSITIONS.length],
      widthClass: isPortrait
        ? portraitWidths[index] ?? PORTRAIT_WIDTHS[index % PORTRAIT_WIDTHS.length]
        : landscapeWidths[index] ?? LANDSCAPE_WIDTHS[index % LANDSCAPE_WIDTHS.length],
      delayClass: delays[index] ?? ANIMATION_DELAYS[index % ANIMATION_DELAYS.length],
      priority: index < 2,
    };
  });
}

export function RefreshableScatteredGallery({
  photos,
  managedByParent = false,
  refreshToken = 0,
}: {
  photos: GalleryPhoto[];
  managedByParent?: boolean;
  refreshToken?: number;
}) {
  const [items, setItems] = useState<ScatteredStackItem[]>(() => buildItems(photos, false));
  const [revision, setRevision] = useState(0);
  const managedItems = useMemo(() => buildItems(photos, refreshToken > 0), [photos, refreshToken]);

  const refresh = useCallback(() => {
    setItems(buildItems(photos, true));
    setRevision((value) => value + 1);
  }, [photos]);

  useEffect(() => {
    if (managedByParent) return;

    function onRefresh() {
      refresh();
    }

    window.addEventListener("home-gallery-refresh", onRefresh);
    return () => {
      window.removeEventListener("home-gallery-refresh", onRefresh);
    };
  }, [managedByParent, refresh]);

  if (photos.length === 0) {
    return null;
  }

  const displayItems = managedByParent ? managedItems : items;
  const displayRevision = managedByParent ? refreshToken : revision;

  return (
    <section className="relative">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={displayRevision}
          initial={{ opacity: 0, y: 10, scale: 0.995 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 1.006 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
        >
          <ScatteredStack items={displayItems} enableDevelopEffect={displayRevision === 0} />
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

const SINGLE_LAYER_VARIANTS = [
  ["z-30 translate-x-0 translate-y-0 rotate-[0.6deg] opacity-100 md:group-hover:-translate-y-1 md:group-hover:rotate-[1deg]"],
  ["z-30 translate-x-0 translate-y-0 -rotate-[0.6deg] opacity-100 md:group-hover:-translate-y-1 md:group-hover:-rotate-[1deg]"],
  ["z-30 translate-x-0 translate-y-0 rotate-[0.2deg] opacity-100 md:group-hover:-translate-y-1 md:group-hover:rotate-[0.8deg]"],
];

const DOUBLE_LAYER_VARIANTS = [
  [
    "z-20 -translate-x-3 translate-y-2 -rotate-[4deg] opacity-78 md:group-hover:-translate-x-4 md:group-hover:translate-y-2.5 md:group-hover:-rotate-[6deg]",
    "z-30 translate-x-1 -translate-y-0.5 rotate-[2deg] opacity-100 md:group-hover:translate-x-1.5 md:group-hover:-translate-y-1 md:group-hover:rotate-[3deg]",
  ],
  [
    "z-20 translate-x-3 translate-y-2 rotate-[4deg] opacity-78 md:group-hover:translate-x-4 md:group-hover:translate-y-2.5 md:group-hover:rotate-[6deg]",
    "z-30 -translate-x-1 -translate-y-0.5 -rotate-[2deg] opacity-100 md:group-hover:-translate-x-1.5 md:group-hover:-translate-y-1 md:group-hover:-rotate-[3deg]",
  ],
  [
    "z-20 -translate-x-2.5 translate-y-2.5 rotate-[3deg] opacity-75 md:group-hover:-translate-x-3.5 md:group-hover:translate-y-3 md:group-hover:rotate-[5deg]",
    "z-30 translate-x-1 -translate-y-1 -rotate-[1.5deg] opacity-100 md:group-hover:translate-x-1.5 md:group-hover:-translate-y-1.5 md:group-hover:-rotate-[2.5deg]",
  ],
];

const TRIPLE_LAYER_VARIANTS = [
  [
    "z-10 -translate-x-5 translate-y-3 -rotate-[8deg] opacity-42 md:group-hover:-translate-x-6.5 md:group-hover:translate-y-4 md:group-hover:-rotate-[10deg]",
    "z-20 -translate-x-1.5 translate-y-1 rotate-[3deg] opacity-74 md:group-hover:-translate-x-2 md:group-hover:translate-y-1.5 md:group-hover:rotate-[4deg]",
    "z-30 translate-x-1 -translate-y-0.5 -rotate-[1deg] opacity-100 md:group-hover:translate-x-1.5 md:group-hover:-translate-y-1 md:group-hover:-rotate-[2deg]",
  ],
  [
    "z-10 translate-x-5 translate-y-3 rotate-[8deg] opacity-42 md:group-hover:translate-x-6.5 md:group-hover:translate-y-4 md:group-hover:rotate-[10deg]",
    "z-20 translate-x-1.5 translate-y-1 -rotate-[3deg] opacity-74 md:group-hover:translate-x-2 md:group-hover:translate-y-1.5 md:group-hover:-rotate-[4deg]",
    "z-30 -translate-x-1 -translate-y-0.5 rotate-[1deg] opacity-100 md:group-hover:-translate-x-1.5 md:group-hover:-translate-y-1 md:group-hover:rotate-[2deg]",
  ],
  [
    "z-10 -translate-x-4 translate-y-3 rotate-[6deg] opacity-40 md:group-hover:-translate-x-5.5 md:group-hover:translate-y-3.5 md:group-hover:rotate-[8deg]",
    "z-20 translate-x-1 translate-y-1 -rotate-[4deg] opacity-72 md:group-hover:translate-x-1.5 md:group-hover:translate-y-1.5 md:group-hover:-rotate-[5deg]",
    "z-30 -translate-x-0.5 -translate-y-0.5 rotate-[1.5deg] opacity-100 md:group-hover:-translate-x-1 md:group-hover:-translate-y-1 md:group-hover:rotate-[2.5deg]",
  ],
  [
    "z-10 translate-x-4 translate-y-3 -rotate-[6deg] opacity-40 md:group-hover:translate-x-5.5 md:group-hover:translate-y-3.5 md:group-hover:-rotate-[8deg]",
    "z-20 -translate-x-1 translate-y-1 rotate-[4deg] opacity-72 md:group-hover:-translate-x-1.5 md:group-hover:translate-y-1.5 md:group-hover:rotate-[5deg]",
    "z-30 translate-x-0.5 -translate-y-0.5 -rotate-[1.5deg] opacity-100 md:group-hover:translate-x-1 md:group-hover:-translate-y-1 md:group-hover:-rotate-[2.5deg]",
  ],
];

const CARD_ROTATIONS = ["rotate-[0.8deg]", "-rotate-[0.8deg]", "rotate-[0.4deg]", "-rotate-[0.4deg]"];

function getLayerClasses(previewCount: number, cardIndex: number): string[] {
  if (previewCount <= 1) {
    return SINGLE_LAYER_VARIANTS[cardIndex % SINGLE_LAYER_VARIANTS.length];
  }
  if (previewCount === 2) {
    return DOUBLE_LAYER_VARIANTS[cardIndex % DOUBLE_LAYER_VARIANTS.length];
  }
  return TRIPLE_LAYER_VARIANTS[cardIndex % TRIPLE_LAYER_VARIANTS.length];
}

function pickVisibleCollections(
  items: CollectionPileItem[],
  activeCategorySlug?: string,
): CollectionPileItem[] {
  const filtered = items.filter((item) => item.slug !== activeCategorySlug);
  return filtered.slice(0, MAX_VISIBLE_COLLECTIONS);
}

function CollectionPileCard({ item, index }: { item: CollectionPileItem; index: number }) {
  const layered = [...item.previews].slice(0, 3).reverse();
  const layerClasses = getLayerClasses(layered.length, index);

  return (
    <Link
      href={`/category/${encodeURIComponent(item.slug)}?from=home`}
      className="group block"
      onClick={() => {
        emitSiteEvent({
          eventType: "collection_open",
          path: `/category/${encodeURIComponent(item.slug)}?from=home`,
          metadata: {
            collectionSlug: item.slug,
            collectionName: item.name,
          },
        });
        try {
          sessionStorage.setItem("home:restore-scroll-pending", "1");
          sessionStorage.setItem("home:restore-scroll-top", "0");
        } catch {
          // Ignore storage failures and continue navigation.
        }
      }}
    >
      <figure className={`transition-transform duration-500 md:hover:-translate-y-1 ${CARD_ROTATIONS[index % CARD_ROTATIONS.length]}`}>
        <div className="relative mx-auto aspect-[4/3] w-full max-w-[360px]">
          {layered.map((photo, layerIndex) => {
            const layerClass = layerClasses[layerIndex] ?? layerClasses[layerClasses.length - 1];
            return (
              <div
                key={`${item.id}-${photo.id}-${layerIndex}`}
                className={`absolute inset-0 overflow-hidden rounded-xl border border-border/70 bg-background shadow-[0_22px_42px_-24px_rgba(0,0,0,0.45)] transition-all duration-500 ${layerClass}`}
              >
                <Image
                  src={photo.src}
                  alt={photo.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="h-full w-full object-cover grayscale-[8%] transition-all duration-500 md:group-hover:grayscale-0"
                />
              </div>
            );
          })}
        </div>
        <figcaption className="mt-6 text-center">
          <p className="text-lg md:text-xl font-light italic tracking-tight text-foreground">{item.name}</p>
          <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-text-soft">Open Collection</p>
        </figcaption>
      </figure>
    </Link>
  );
}

export function RefreshableCollectionPiles({
  items,
  activeCategorySlug,
}: {
  items: CollectionPileItem[];
  activeCategorySlug?: string;
}) {
  const visibleItems = pickVisibleCollections(items, activeCategorySlug);
  const revision = visibleItems.map((item) => item.id).join("|");

  if (visibleItems.length === 0) {
    return null;
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={revision}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="grid grid-cols-1 gap-14 md:grid-cols-2 xl:grid-cols-3"
      >
        {visibleItems.map((collection, index) => (
          <CollectionPileCard key={collection.id} item={collection} index={index} />
        ))}
      </motion.div>
    </AnimatePresence>
  );
}
