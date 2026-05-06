"use client";

import { useEffect, useRef, useState } from "react";
import { type FilterSort, type GalleryFilters } from "@/lib/gallery/filter-query";

const SORT_OPTIONS: Array<{ value: FilterSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "title_asc", label: "A → Z" },
  { value: "title_desc", label: "Z → A" },
];

export function ResultSortControl({
  filters,
  isBusy = false,
  onSortSelect,
}: {
  filters: GalleryFilters;
  isBusy?: boolean;
  onSortSelect: (sort: FilterSort) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const currentSort = filters.sort;

  const activeLabel = currentSort ? SORT_OPTIONS.find((option) => option.value === currentSort)?.label : undefined;
  const menuOpen = isOpen && !isBusy;

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const root = rootRef.current;
      if (!root) return;
      const target = event.target;
      if (target instanceof Node && !root.contains(target)) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  return (
    <div ref={rootRef} className="relative z-[70] isolate">
      <button
        type="button"
        onClick={() => {
          if (isBusy) return;
          setIsOpen((value) => !value);
        }}
        disabled={isBusy}
        className={`inline-flex h-7 items-center gap-1 rounded-full border pl-2.5 pr-1.5 text-[10px] leading-none font-mono tracking-[0.1em] transition-colors sm:pl-3 sm:pr-2 sm:text-[11px] sm:uppercase sm:tracking-[0.16em] ${
          currentSort
            ? "border-foreground/55 bg-foreground/10 text-foreground"
            : "border-border text-foreground hover:bg-foreground hover:text-background"
        } ${isBusy ? "cursor-wait opacity-70" : ""}`}
      >
        <span className="sm:hidden">{activeLabel ? "Sorted" : "Sort"}</span>
        <span className="hidden sm:inline">{activeLabel ? `Sort: ${activeLabel}` : "Sort"}</span>
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          className={`h-[11px] w-[11px] shrink-0 transition-transform duration-200 ${menuOpen ? "rotate-180" : ""}`}
        >
          <path d="M2.25 4.5L6 8.25L9.75 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {menuOpen ? (
        <div
          className="absolute right-0 top-[calc(100%+8px)] z-[80] min-w-[190px] rounded-lg border border-[color:var(--border)] bg-[color:var(--background)]/96 p-2 text-[color:var(--foreground)] shadow-[0_18px_36px_-22px_rgba(0,0,0,0.55)] pointer-events-auto sm:min-w-[208px]"
          role="dialog"
          aria-label="Sort options"
        >
          <div className="grid grid-cols-1 gap-1">
            {SORT_OPTIONS.map((option) => {
              const isActive = currentSort === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    if (option.value === currentSort || isBusy) return;
                    setIsOpen(false);
                    onSortSelect(option.value);
                  }}
                  disabled={isBusy}
                  className={`rounded-md border px-3 py-2 text-left text-[11px] font-mono uppercase tracking-[0.16em] transition-colors ${
                    isActive
                      ? "border-foreground/55 bg-foreground/10 text-foreground"
                      : "border-border text-foreground hover:bg-foreground hover:text-background"
                  } ${isBusy ? "cursor-wait opacity-70" : ""}`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
