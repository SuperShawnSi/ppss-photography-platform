"use client";

import { useRef, useState } from "react";
import { THEME_COOKIE_NAME, type ThemeMode } from "@/lib/theme";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;
const THEME_TRANSITION_DURATION_MS = 280;
const IOS_SCRIM_DURATION_MS = 220;

function getThemeFromDom(): ThemeMode {
  if (typeof document === "undefined") {
    return "light";
  }
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function persistTheme(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  localStorage.setItem(THEME_COOKIE_NAME, theme);
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
}

function applyTheme(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

function suppressMotionFrame(timerRef: { current: number | null }) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const root = document.documentElement;
  root.classList.add("theme-transitioning");
  // Force style flush so WebKit applies transition rules before theme variables change.
  void root.offsetHeight;
  if (timerRef.current) {
    window.clearTimeout(timerRef.current);
  }
  timerRef.current = window.setTimeout(() => {
    root.classList.remove("theme-transitioning");
    timerRef.current = null;
  }, THEME_TRANSITION_DURATION_MS);
}

function isIOSDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const iOSLike = /iPad|iPhone|iPod/.test(ua);
  const iPadOSDesktopUA = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return iOSLike || iPadOSDesktopUA;
}

function runIosThemeScrim(timerRef: { current: number | null }) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const root = document.documentElement;
  const previousBackground = getComputedStyle(root).getPropertyValue("--background").trim();
  root.style.setProperty("--theme-scrim-color", previousBackground || getComputedStyle(root).backgroundColor);
  root.classList.add("theme-ios-swap");
  root.classList.remove("theme-ios-swap-fadeout");

  window.requestAnimationFrame(() => {
    root.classList.add("theme-ios-swap-fadeout");
  });

  if (timerRef.current) {
    window.clearTimeout(timerRef.current);
  }
  timerRef.current = window.setTimeout(() => {
    root.classList.remove("theme-ios-swap", "theme-ios-swap-fadeout");
    root.style.removeProperty("--theme-scrim-color");
    timerRef.current = null;
  }, IOS_SCRIM_DURATION_MS + 80);
}

type ThemeToggleProps = {
  className?: string;
  iconClassName?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
};

export function ThemeToggle({
  className,
  iconClassName,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
}: ThemeToggleProps) {
  const [theme, setTheme] = useState<ThemeMode>(() => getThemeFromDom());
  const transitionTimerRef = useRef<number | null>(null);
  const iosScrimTimerRef = useRef<number | null>(null);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    if (isIOSDevice()) {
      runIosThemeScrim(iosScrimTimerRef);
      applyTheme(nextTheme);
      persistTheme(nextTheme);
      setTheme(nextTheme);
      return;
    }
    suppressMotionFrame(transitionTimerRef);
    window.requestAnimationFrame(() => {
      applyTheme(nextTheme);
      persistTheme(nextTheme);
      setTheme(nextTheme);
    });
  };

  const buttonClassName = [
    "group inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--border)]",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const glyphClassName = [
    "material-symbols-outlined block text-[20px] leading-none transition-colors duration-200",
    iconClassName,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      onClick={toggleTheme}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={onBlur}
      className={buttonClassName}
      aria-label="Toggle Theme"
    >
      <span
        className={glyphClassName}
        suppressHydrationWarning
      >
        {theme === "light" ? "dark_mode" : "light_mode"}
      </span>
    </button>
  );
}
