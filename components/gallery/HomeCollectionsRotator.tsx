"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshableCollectionPiles, type CollectionPileItem } from "@/components/gallery/RefreshableScatteredGallery";

type HomeCollectionsCursorResponse = {
  items: CollectionPileItem[];
  nextCursor: string | null;
};

const HOME_COLLECTION_LIMIT = 6;

function buildRequestPath(nextCursor: string, excludeSlug?: string) {
  const params = new URLSearchParams();
  params.set("cursor", nextCursor);
  params.set("limit", String(HOME_COLLECTION_LIMIT));
  if (excludeSlug) {
    params.set("excludeSlug", excludeSlug);
  }
  return `/api/home/collections?${params.toString()}`;
}

export function HomeCollectionsRotator({
  initialItems,
  initialNextCursor,
  activeCategorySlug,
}: {
  initialItems: CollectionPileItem[];
  initialNextCursor: string | null;
  activeCategorySlug?: string;
}) {
  const [items, setItems] = useState<CollectionPileItem[]>(initialItems);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [prefetchedPage, setPrefetchedPage] = useState<HomeCollectionsCursorResponse | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const isPrefetchingRef = useRef(false);

  useEffect(() => {
    setItems(initialItems);
    setNextCursor(initialNextCursor);
    setPrefetchedPage(null);
  }, [initialItems, initialNextCursor]);

  const requestPath = useMemo(() => {
    if (!nextCursor) return null;
    return buildRequestPath(nextCursor, activeCategorySlug);
  }, [activeCategorySlug, nextCursor]);

  const fetchCursorPage = useCallback(
    async (targetCursor: string): Promise<HomeCollectionsCursorResponse | null> => {
      const response = await fetch(buildRequestPath(targetCursor, activeCategorySlug), {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        return null;
      }
      const payload = (await response.json()) as HomeCollectionsCursorResponse;
      return payload;
    },
    [activeCategorySlug],
  );

  useEffect(() => {
    if (!requestPath || prefetchedPage || isPrefetchingRef.current) return;

    let cancelled = false;
    isPrefetchingRef.current = true;

    fetch(requestPath, { method: "GET", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as HomeCollectionsCursorResponse;
      })
      .then((payload) => {
        if (cancelled || !payload) return;
        setPrefetchedPage(payload);
      })
      .catch(() => {
        // Ignore prefetch failure and retry on next refresh.
      })
      .finally(() => {
        isPrefetchingRef.current = false;
      });

    return () => {
      cancelled = true;
    };
  }, [prefetchedPage, requestPath]);

  const rotateCollections = useCallback(async () => {
    if (isSwitching) return;

    if (prefetchedPage) {
      setItems(prefetchedPage.items);
      setNextCursor(prefetchedPage.nextCursor);
      setPrefetchedPage(null);
      return;
    }

    if (!nextCursor) return;
    setIsSwitching(true);
    try {
      const payload = await fetchCursorPage(nextCursor);
      if (!payload) return;
      setItems(payload.items);
      setNextCursor(payload.nextCursor);
      setPrefetchedPage(null);
    } finally {
      setIsSwitching(false);
    }
  }, [fetchCursorPage, isSwitching, nextCursor, prefetchedPage]);

  useEffect(() => {
    function onRefresh() {
      void rotateCollections();
    }
    window.addEventListener("home-gallery-refresh", onRefresh);
    return () => {
      window.removeEventListener("home-gallery-refresh", onRefresh);
    };
  }, [rotateCollections]);

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      <RefreshableCollectionPiles items={items} activeCategorySlug={activeCategorySlug} />
      {isSwitching ? (
        <div className="text-center text-[10px] uppercase tracking-[0.2em] text-text-soft/80 animate-pulse">Updating recommendations...</div>
      ) : null}
    </div>
  );
}
