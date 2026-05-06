"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useState } from "react";

export function NotFoundAutoRedirectCountdown({
  seconds,
  href,
}: {
  seconds: number;
  href: string;
}) {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState(seconds);

  useEffect(() => {
    const deadline = Date.now() + seconds * 1000;

    const updateTimeLeft = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };

    updateTimeLeft();
    const intervalTimer = window.setInterval(updateTimeLeft, 250);
    const redirectTimer = window.setTimeout(() => {
      startTransition(() => {
        router.replace(href);
      });
    }, seconds * 1000);

    return () => {
      window.clearInterval(intervalTimer);
      window.clearTimeout(redirectTimer);
    };
  }, [href, router, seconds]);

  return (
    <div className="mt-6 flex justify-center">
      <p className="flex w-full max-w-full items-center justify-center gap-2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.16em] text-text-soft tabular-nums">
        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
          <span className="material-symbols-outlined text-[16px] leading-none">autorenew</span>
        </span>
        Redirecting to home in {secondsLeft}s
      </p>
    </div>
  );
}
