import { describe, expect, it } from "vitest";
import { buildHomeSummaryLabel } from "@/lib/gallery/home-summary";

describe("buildHomeSummaryLabel", () => {
  it("prefers exact published frame and collection counts when available", () => {
    expect(
      buildHomeSummaryLabel({
        publishedPhotoCount: 87,
        totalCollections: 14,
        candidateCount: 24,
        landingPageSize: 24,
      }),
    ).toBe("87 Frames · 14 Collections");
  });

  it("falls back to legacy labels when exact counts are unavailable", () => {
    expect(
      buildHomeSummaryLabel({
        publishedPhotoCount: null,
        totalCollections: null,
        candidateCount: 36,
        landingPageSize: 24,
      }),
    ).toBe("Featured Selection");

    expect(
      buildHomeSummaryLabel({
        publishedPhotoCount: null,
        totalCollections: null,
        candidateCount: 12,
        landingPageSize: 24,
      }),
    ).toBe("12 Frames");
  });

  it("does not render collection-only partial stats", () => {
    expect(
      buildHomeSummaryLabel({
        publishedPhotoCount: null,
        totalCollections: 10,
        candidateCount: 24,
        landingPageSize: 24,
      }),
    ).toBe("Archive");
  });
});
