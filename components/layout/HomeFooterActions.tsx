"use client";

import { useEffect, useRef, useState } from "react";

const GITHUB_URL = "https://github.com/SuperShawnSi";
const XIAOHONGSHU_URL = "https://www.xiaohongshu.com/user/profile/60ab4fb3000000000101d3e2";

type HintKey = "github" | "read_note";

const FOOTER_ICON_BUTTON_CLASS =
  "group inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full leading-none text-[color:var(--foreground)] transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--border)]";
const FOOTER_ICON_GLYPH_CLASS =
  "material-symbols-outlined block text-[20px] leading-none transition-transform duration-300 [font-variation-settings:'FILL'_0,'wght'_500,'GRAD'_0,'opsz'_24]";

export function HomeFooterActions() {
  const [visibleHint, setVisibleHint] = useState<HintKey | null>(null);
  const [supportsHover, setSupportsHover] = useState(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setSupportsHover(media.matches);
    sync();

    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", sync);
      return () => {
        media.removeEventListener("change", sync);
        if (timerRef.current) window.clearTimeout(timerRef.current);
      };
    }

    media.addListener(sync);
    return () => {
      media.removeListener(sync);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function openHintAfterDelay(key: HintKey) {
    if (!supportsHover) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setVisibleHint(key);
    }, 1000);
  }

  function closeHint() {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setVisibleHint(null);
  }

  return (
    <div className="flex items-center gap-2 md:gap-4 md:mr-1 lg:mr-1.5">
      <HintLink
        href={GITHUB_URL}
        icon="code"
        hintKey="github"
        hintText="GitHub"
        visibleHint={visibleHint}
        supportsHover={supportsHover}
        onEnter={openHintAfterDelay}
        onLeave={closeHint}
        ariaLabel="Open GitHub profile"
      />
      <HintLink
        href={XIAOHONGSHU_URL}
        icon="photo_camera"
        hintKey="read_note"
        hintText="Red Note"
        visibleHint={visibleHint}
        supportsHover={supportsHover}
        onEnter={openHintAfterDelay}
        onLeave={closeHint}
        ariaLabel="Open Xiaohongshu profile"
      />
    </div>
  );
}

function HintLink({
  href,
  icon,
  hintKey,
  hintText,
  visibleHint,
  supportsHover,
  onEnter,
  onLeave,
  ariaLabel,
}: {
  href: string;
  icon: string;
  hintKey: HintKey;
  hintText: string;
  visibleHint: HintKey | null;
  supportsHover: boolean;
  onEnter: (key: HintKey) => void;
  onLeave: () => void;
  ariaLabel: string;
}) {
  return (
    <div className="relative">
      <a
        className={FOOTER_ICON_BUTTON_CLASS}
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={ariaLabel}
        onMouseEnter={() => onEnter(hintKey)}
        onMouseLeave={onLeave}
        onFocus={() => onEnter(hintKey)}
        onBlur={onLeave}
      >
        <span className={`${FOOTER_ICON_GLYPH_CLASS} group-hover:scale-110 group-hover:-translate-y-0.5`}>{icon}</span>
      </a>
      <HintBubble show={supportsHover && visibleHint === hintKey} text={hintText} />
    </div>
  );
}

function HintBubble({ show, text }: { show: boolean; text: string }) {
  return (
    <span
      className={`pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded border border-[color:var(--border)] bg-background/90 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-[color:var(--text-soft)] backdrop-blur-sm transition-all duration-200 ${
        show ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
      }`}
    >
      {text}
    </span>
  );
}
