"use client";

import Image from "next/image";
import { useState } from "react";
import { PhotoGuard } from "@/components/shared/PhotoGuard";
import { LoadingPill } from "@/components/shared/LoadingPill";

const ABOUT_IMAGE_BLUR_DATA_URL =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHdpZHRoPSc0MCcgaGVpZ2h0PSc1MCcgdmlld0JveD0nMCAwIDQwIDUwJz48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9J2cnIHgxPScwJyB5MT0nMCcgeDI9JzAnIHkyPScxJz48c3RvcCBvZmZzZXQ9JzAlJyBzdG9wLWNvbG9yPScjZTVlN2ViJy8+PHN0b3Agb2Zmc2V0PScxMDAlJyBzdG9wLWNvbG9yPScjY2JkNWUxJy8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9JzQwJyBoZWlnaHQ9JzUwJyBmaWxsPSd1cmwoI2cpJy8+PC9zdmc+";

export function AboutPortrait({ src, alt }: { src: string; alt: string }) {
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <PhotoGuard className="relative aspect-[4/5] w-full overflow-hidden rounded-[10px]" showHoverBadge={false}>
      <div
        className={`pointer-events-none absolute inset-0 z-[5] flex items-center justify-center rounded-[10px] transition-opacity duration-300 ${
          isLoaded ? "opacity-0" : "opacity-100"
        }`}
        aria-hidden="true"
      >
        <LoadingPill label="Developing portrait..." size="sm" />
      </div>

      <Image
        src={src}
        alt={alt}
        fill
        draggable={false}
        className={`block object-cover transition-opacity duration-500 ${isLoaded ? "opacity-100" : "opacity-0"}`}
        sizes="(max-width: 768px) 100vw, 50vw"
        placeholder="blur"
        blurDataURL={ABOUT_IMAGE_BLUR_DATA_URL}
        priority
        onLoad={() => setIsLoaded(true)}
      />
    </PhotoGuard>
  );
}
