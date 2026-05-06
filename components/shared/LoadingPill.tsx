"use client";

type LoadingPillSize = "sm" | "md";

export function LoadingPill({
  label,
  size = "md",
}: {
  label: string;
  size?: LoadingPillSize;
}) {
  const sizeClass =
    size === "sm"
      ? "gap-2.5 px-4 py-2 text-[11px] tracking-[0.12em]"
      : "gap-3 px-5 py-2.5 text-sm tracking-[0.08em] md:text-base";
  const spinnerClass = size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center rounded-full border border-border/70 bg-background/85 font-serif text-text-soft shadow-[0_18px_42px_-34px_rgba(0,0,0,0.55)] backdrop-blur-sm ${sizeClass}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={`animate-spin text-text-soft ${spinnerClass}`}
        fill="none"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity="0.25" />
        <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span>{label}</span>
    </div>
  );
}
