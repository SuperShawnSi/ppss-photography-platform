"use client";

import { useLayoutEffect } from "react";

export function ScrollToTopOnMount() {
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  return null;
}
