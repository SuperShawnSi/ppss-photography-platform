"use client";

import type { SiteEventType } from "@/lib/site-events";

type SiteEventPayload = {
  eventType: SiteEventType;
  path: string;
  metadata?: Record<string, unknown>;
};

export function emitSiteEvent(payload: SiteEventPayload): void {
  const body = JSON.stringify({
    eventType: payload.eventType,
    path: payload.path,
    metadata: payload.metadata ?? {},
  });

  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const blob = new Blob([body], { type: "application/json" });
    navigator.sendBeacon("/api/site-events", blob);
    return;
  }

  void fetch("/api/site-events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
    cache: "no-store",
  }).catch(() => {
    // Ignore tracking failures.
  });
}
