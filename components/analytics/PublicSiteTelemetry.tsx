"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { emitSiteEvent } from "@/lib/client/site-events";

function shouldSkipPath(pathname: string) {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api") ||
    pathname === "/access" ||
    pathname.startsWith("/invite/")
  );
}

function joinPathAndQuery(pathname: string, search: string) {
  return search ? `${pathname}?${search}` : pathname;
}

export function PublicSiteTelemetry() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const trackedRef = useRef<string>("");

  useEffect(() => {
    if (!pathname || shouldSkipPath(pathname)) return;

    const search = searchParams.toString();
    const fullPath = joinPathAndQuery(pathname, search);
    const trackingKey = `${pathname}::${search}`;
    if (trackedRef.current === trackingKey) return;
    trackedRef.current = trackingKey;

    emitSiteEvent({
      eventType: "page_view",
      path: fullPath,
    });

    if (pathname.startsWith("/photo/")) {
      const photoId = pathname.split("/")[2]?.trim();
      if (photoId) {
        emitSiteEvent({
          eventType: "photo_detail_view",
          path: fullPath,
          metadata: { photoId },
        });
      }
    }
  }, [pathname, searchParams]);

  return null;
}
