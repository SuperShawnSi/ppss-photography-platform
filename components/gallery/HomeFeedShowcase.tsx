"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshableLandingHero } from "@/components/gallery/RefreshableLandingHero";
import { RefreshableScatteredGallery } from "@/components/gallery/RefreshableScatteredGallery";
import { buildHomeFeedBatch, type HomeFeedBatch, type HomeFeedCandidate } from "@/lib/gallery/home-feed";

const HERO_COUNT = 5;
const GALLERY_COUNT = 24;
const ROTATION_STEP = 11;

type HomeFeedShowcaseState = {
  batch: HomeFeedBatch<HomeFeedCandidate>;
  seenIds: string[];
  refreshIndex: number;
};

function buildInitialState(candidates: HomeFeedCandidate[]): HomeFeedShowcaseState {
  const batch = buildHomeFeedBatch(candidates, {
    heroCount: HERO_COUNT,
    galleryCount: GALLERY_COUNT,
    rotationOffset: 0,
  });

  return {
    batch,
    seenIds: batch.usedIds,
    refreshIndex: 0,
  };
}

export function HomeFeedShowcase({
  candidates,
  summaryLabel,
}: {
  candidates: HomeFeedCandidate[];
  summaryLabel: string;
}) {
  const [state, setState] = useState<HomeFeedShowcaseState>(() => buildInitialState(candidates));

  useEffect(() => {
    setState(buildInitialState(candidates));
  }, [candidates]);

  const rotate = useCallback(() => {
    setState((current) => {
      const nextRefreshIndex = current.refreshIndex + 1;
      const nextBatch = buildHomeFeedBatch(candidates, {
        heroCount: HERO_COUNT,
        galleryCount: GALLERY_COUNT,
        excludeIds: current.seenIds,
        rotationOffset: nextRefreshIndex * ROTATION_STEP,
      });

      return {
        batch: nextBatch,
        refreshIndex: nextRefreshIndex,
        seenIds: nextBatch.resetExclusions
          ? nextBatch.usedIds
          : Array.from(new Set([...current.seenIds, ...nextBatch.usedIds])),
      };
    });
  }, [candidates]);

  useEffect(() => {
    function onRefresh() {
      rotate();
    }

    window.addEventListener("home-gallery-refresh", onRefresh);
    return () => {
      window.removeEventListener("home-gallery-refresh", onRefresh);
    };
  }, [rotate]);

  return (
    <>
      <RefreshableLandingHero
        photos={state.batch.heroPhotos}
        summaryLabel={summaryLabel}
        managedByParent
        refreshToken={state.refreshIndex}
      />
      <RefreshableScatteredGallery
        photos={state.batch.galleryPhotos}
        managedByParent
        refreshToken={state.refreshIndex}
      />
    </>
  );
}
