"use client";

import { useLayoutEffect } from "react";

const RESTORE_PENDING_KEY = "home:restore-scroll-pending";
const RESTORE_TOP_KEY = "home:restore-scroll-top";

export function HomeScrollRestorer({ enabled = true }: { enabled?: boolean }) {
  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    try {
      const pending = sessionStorage.getItem(RESTORE_PENDING_KEY);
      if (pending !== "1") {
        return;
      }

      const rawTop = sessionStorage.getItem(RESTORE_TOP_KEY);
      const parsedTop = Number(rawTop);
      sessionStorage.removeItem(RESTORE_PENDING_KEY);
      const top = Number.isFinite(parsedTop) && parsedTop >= 0 ? parsedTop : 0;

      window.history.scrollRestoration = "manual";
      window.scrollTo({ top, behavior: "auto" });
      window.history.scrollRestoration = "auto";
    } catch {
      // Ignore storage failures.
    }
  }, [enabled]);

  return null;
}
