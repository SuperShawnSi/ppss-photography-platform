function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

type BuildHomeSummaryLabelInput = {
  publishedPhotoCount: number | null;
  totalCollections: number | null;
  candidateCount: number;
  landingPageSize: number;
};

export function buildHomeSummaryLabel({
  publishedPhotoCount,
  totalCollections,
  candidateCount,
  landingPageSize,
}: BuildHomeSummaryLabelInput) {
  const hasPublishedFrames = typeof publishedPhotoCount === "number" && publishedPhotoCount >= 0;
  const hasCollections = typeof totalCollections === "number" && totalCollections >= 0;

  if (hasPublishedFrames && hasCollections) {
    return `${formatNumber(publishedPhotoCount)} Frames · ${formatNumber(totalCollections)} Collections`;
  }

  if (hasPublishedFrames) {
    return `${formatNumber(publishedPhotoCount)} Frames`;
  }

  if (hasCollections) {
    return "Archive";
  }

  return candidateCount > landingPageSize ? "Featured Selection" : `${candidateCount} Frames`;
}
