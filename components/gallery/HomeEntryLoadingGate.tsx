"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { LoadingPill } from "@/components/shared/LoadingPill";

export function HomeEntryLoadingGate({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const [isGateVisible, setIsGateVisible] = useState(enabled);

  useEffect(() => {
    setIsGateVisible(enabled);
  }, [enabled]);

  useEffect(() => {
    if (!isGateVisible) return;

    const timer = window.setTimeout(() => {
      setIsGateVisible(false);
      const url = new URL(window.location.href);
      if (url.searchParams.has("entry")) {
        url.searchParams.delete("entry");
        const next = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState(window.history.state, "", next);
      }
    }, 420);

    return () => window.clearTimeout(timer);
  }, [isGateVisible]);

  if (isGateVisible) {
    return (
      <div className="flex min-h-[42vh] flex-col items-center justify-center gap-4 animate-fade-up">
        <LoadingPill label="Loading gallery frames..." />
      </div>
    );
  }

  return <>{children}</>;
}
