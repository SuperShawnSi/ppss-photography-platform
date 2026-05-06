"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { ThemeToggle } from "./ThemeToggle";

type HintKey = "home" | "archive" | "about" | "refresh" | "theme";

const ICON_BUTTON_CLASS =
  "group inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full leading-none text-[color:var(--foreground)] transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--border)]";
const ICON_FONT_CLASS =
  "material-symbols-outlined block text-[20px] leading-none [font-variation-settings:'FILL'_0,'wght'_500,'GRAD'_0,'opsz'_24]";

export function Navbar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isHomePath = pathname === "/";
  const hasActiveHomeFilters =
    isHomePath &&
    Boolean(
      searchParams.get("view") ||
        searchParams.get("category") ||
        searchParams.get("q") ||
        searchParams.getAll("tag").length > 0 ||
        searchParams.get("focalMin") ||
        searchParams.get("focalMax") ||
        searchParams.get("apertureMin") ||
        searchParams.get("apertureMax") ||
        searchParams.get("sort"),
    );
  const showRefresh = isHydrated && isHomePath && !hasActiveHomeFilters;
  const homeHref = "/?entry=logo";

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
        if (timerRef.current) {
          window.clearTimeout(timerRef.current);
        }
      };
    }

    media.addListener(sync);
    return () => {
      media.removeListener(sync);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function openHintAfterDelay(key: HintKey) {
    if (!supportsHover) return;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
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

  function handleRefresh() {
    window.dispatchEvent(new CustomEvent("home-gallery-refresh"));
  }

  return (
    <header className="fixed left-0 right-0 top-0 z-[100] flex items-center justify-between bg-background/80 px-4 py-4 backdrop-blur-sm transition-all duration-300 md:px-12 md:py-6 lg:px-20">
      <Link href={homeHref} className="group inline-flex items-center gap-3 py-1 leading-none">
        <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/70 bg-background/75 text-foreground shadow-[0_2px_12px_rgba(15,23,42,0.08)] transition-all duration-300 group-hover:scale-[1.015] group-hover:border-border dark:shadow-[0_2px_12px_rgba(2,6,23,0.34)] md:h-11 md:w-11">
          <Image
            src="/icons/android-chrome-512x512.png"
            alt="PP@SS logo"
            fill
            sizes="(max-width: 768px) 40px, 44px"
            className="object-cover p-[3px] transition-transform duration-300 ease-out group-hover:scale-[1.08] group-hover:rotate-6"
            priority
          />
        </span>
        <span className="flex origin-left flex-col leading-none transition-transform duration-300 ease-out group-hover:scale-[1.035]">
          <span className="font-[var(--font-noto-sans)] text-[13px] font-semibold tracking-[0.03em] text-foreground sm:text-[14px] md:text-[15px]">
            Photography Portfolio
          </span>
          <span className="mt-1.5 font-[var(--font-newsreader)] text-[13px] font-medium italic tracking-[0.03em] text-[color:var(--text-soft)] sm:text-[14px]">
            @Shawn Si
          </span>
        </span>
      </Link>

      <nav className="flex items-center gap-2 md:gap-4">
        {showRefresh ? (
          <HintButton
            hintKey="refresh"
            hintText="Refresh Gallery"
            visibleHint={visibleHint}
            supportsHover={supportsHover}
            onEnter={openHintAfterDelay}
            onLeave={closeHint}
            onClick={handleRefresh}
            ariaLabel="Refresh home gallery"
          >
            <span className={`${ICON_FONT_CLASS} transition-transform duration-300 group-hover:rotate-90`}>refresh</span>
          </HintButton>
        ) : null}

        <HintLink
          href="/categories"
          scroll
          hintKey="archive"
          hintText="Archive"
          visibleHint={visibleHint}
          supportsHover={supportsHover}
          onEnter={openHintAfterDelay}
          onLeave={closeHint}
          ariaLabel="Archive"
        >
          <span className={`${ICON_FONT_CLASS} transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-0.5`}>search</span>
        </HintLink>

        <HintLink
          href="/about"
          hintKey="about"
          hintText="About"
          visibleHint={visibleHint}
          supportsHover={supportsHover}
          onEnter={openHintAfterDelay}
          onLeave={closeHint}
          ariaLabel="About"
        >
          <span className={`${ICON_FONT_CLASS} transition-transform duration-300 group-hover:scale-110`}>person</span>
        </HintLink>

        <HintThemeToggle
          hintKey="theme"
          hintText="Toggle Theme"
          visibleHint={visibleHint}
          supportsHover={supportsHover}
          onEnter={openHintAfterDelay}
          onLeave={closeHint}
        />
      </nav>
    </header>
  );
}

type HintCommon = {
  hintKey: HintKey;
  hintText: string;
  visibleHint: HintKey | null;
  supportsHover: boolean;
  onEnter: (key: HintKey) => void;
  onLeave: () => void;
  children: ReactNode;
  ariaLabel: string;
};

function HintLink({
  href,
  scroll = true,
  hintKey,
  hintText,
  visibleHint,
  supportsHover,
  onEnter,
  onLeave,
  children,
  ariaLabel,
}: HintCommon & { href: string; scroll?: boolean }) {
  return (
    <div className="relative">
      <Link
        href={href}
        scroll={scroll}
        aria-label={ariaLabel}
        onMouseEnter={() => onEnter(hintKey)}
        onMouseLeave={onLeave}
        onFocus={() => onEnter(hintKey)}
        onBlur={onLeave}
        className={ICON_BUTTON_CLASS}
      >
        {children}
      </Link>
      <HintBubble show={supportsHover && visibleHint === hintKey} text={hintText} />
    </div>
  );
}

function HintButton({
  hintKey,
  hintText,
  visibleHint,
  supportsHover,
  onEnter,
  onLeave,
  onClick,
  children,
  ariaLabel,
}: HintCommon & { onClick: () => void }) {
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={onClick}
        onMouseEnter={() => onEnter(hintKey)}
        onMouseLeave={onLeave}
        onFocus={() => onEnter(hintKey)}
        onBlur={onLeave}
        className={ICON_BUTTON_CLASS}
      >
        {children}
      </button>
      <HintBubble show={supportsHover && visibleHint === hintKey} text={hintText} />
    </div>
  );
}

function HintThemeToggle({
  hintKey,
  hintText,
  visibleHint,
  supportsHover,
  onEnter,
  onLeave,
}: Omit<HintCommon, "children" | "ariaLabel">) {
  return (
    <div className="relative">
      <ThemeToggle
        onMouseEnter={() => onEnter(hintKey)}
        onMouseLeave={onLeave}
        onFocus={() => onEnter(hintKey)}
        onBlur={onLeave}
        className={ICON_BUTTON_CLASS}
        iconClassName="text-[color:var(--foreground)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 [font-variation-settings:'FILL'_0,'wght'_500,'GRAD'_0,'opsz'_24]"
      />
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
