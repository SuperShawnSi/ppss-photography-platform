"use client";

import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";

interface PhotoGuardProps {
  children: ReactNode;
  className?: string;
  forceVisible?: boolean;
  showHoverBadge?: boolean;
  hoverOnlyReveal?: boolean;
  patternPreset?: "default" | "sparse";
  densityProfile?: "default" | "detail";
  adaptiveWatermarkSizing?: boolean;
}

const COPYRIGHT_BADGE_TEXT = "@ Shawn Si";
const DEFAULT_PATTERN_TEXT = "@ Shawn Si";
const SPARSE_PATTERN_TEXT = "@ Shawn Si";
const PATTERN_ROTATION_DEG = -20;

type PatternStamp = {
  top: number;
  left: number;
  scale: number;
  opacity: number;
};

function createCheckerboardGridPattern(options: {
  rows: number;
  cols: number;
  bleed?: number;
  scale?: number;
  opacity?: number;
  checkerPhase?: 0 | 1;
}): PatternStamp[] {
  const {
    rows,
    cols,
    bleed = 12,
    scale = 0.96,
    opacity = 0.86,
    checkerPhase = 0,
  } = options;

  if (rows <= 0 || cols <= 0) return [];

  const totalHeight = 100 + bleed * 2;
  const totalWidth = 100 + bleed * 2;
  const cellHeight = totalHeight / rows;
  const cellWidth = totalWidth / cols;

  const stamps: PatternStamp[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      // Fill one global image grid with diagonal-only points (checkerboard).
      if ((row + col) % 2 !== checkerPhase) continue;
      const top = -bleed + cellHeight * (row + 0.5);
      const left = -bleed + cellWidth * (col + 0.5);
      stamps.push({ top, left, scale, opacity });
    }
  }

  return stamps;
}

const DEFAULT_PATTERN_STAMPS = createCheckerboardGridPattern({
  rows: 5,
  cols: 7,
  bleed: 14,
  scale: 1,
  opacity: 0.8,
  checkerPhase: 0,
});

const SPARSE_PATTERN_STAMPS = createCheckerboardGridPattern({
  rows: 4,
  cols: 6,
  bleed: 13,
  scale: 1.02,
  opacity: 0.76,
  checkerPhase: 0,
});

const DETAIL_DEFAULT_PATTERN_STAMPS = createCheckerboardGridPattern({
  rows: 25,
  cols: 12,
  bleed: 15,
  scale: 0.96,
  opacity: 0.87,
  checkerPhase: 0,
});

const DETAIL_SPARSE_PATTERN_STAMPS = createCheckerboardGridPattern({
  rows: 20,
  cols: 10,
  bleed: 14,
  scale: 0.95,
  opacity: 0.82,
  checkerPhase: 0,
});

export function PhotoGuard({
  children,
  className = "",
  forceVisible = false,
  showHoverBadge = true,
  hoverOnlyReveal = false,
  patternPreset = "default",
  densityProfile = "default",
  adaptiveWatermarkSizing = false,
}: PhotoGuardProps) {
  const [isTouchLikeDevice, setIsTouchLikeDevice] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 960, height: 640 });

  useEffect(() => {
    const coarseMedia = window.matchMedia("(pointer: coarse)");
    const hoverNoneMedia = window.matchMedia("(hover: none)");
    const sync = () => setIsTouchLikeDevice(coarseMedia.matches || hoverNoneMedia.matches || navigator.maxTouchPoints > 0);
    sync();

    if (typeof coarseMedia.addEventListener === "function" && typeof hoverNoneMedia.addEventListener === "function") {
      coarseMedia.addEventListener("change", sync);
      hoverNoneMedia.addEventListener("change", sync);
      return () => {
        coarseMedia.removeEventListener("change", sync);
        hoverNoneMedia.removeEventListener("change", sync);
      };
    }

    coarseMedia.addListener(sync);
    hoverNoneMedia.addListener(sync);
    return () => {
      coarseMedia.removeListener(sync);
      hoverNoneMedia.removeListener(sync);
    };
  }, []);

  useEffect(() => {
    if (!adaptiveWatermarkSizing) return;
    const node = rootRef.current;
    if (!node) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(1, Math.round(entry.contentRect.width));
      const nextHeight = Math.max(1, Math.round(entry.contentRect.height));
      setContainerSize((current) =>
        current.width === nextWidth && current.height === nextHeight
          ? current
          : { width: nextWidth, height: nextHeight },
      );
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, [adaptiveWatermarkSizing]);

  // 拦截右键菜单
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  // 拦截拖拽
  const handleDragStart = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const patternText = patternPreset === "sparse" ? SPARSE_PATTERN_TEXT : DEFAULT_PATTERN_TEXT;
  const patternStamps =
    densityProfile === "detail"
      ? patternPreset === "sparse"
        ? DETAIL_SPARSE_PATTERN_STAMPS
        : DETAIL_DEFAULT_PATTERN_STAMPS
      : patternPreset === "sparse"
        ? SPARSE_PATTERN_STAMPS
        : DEFAULT_PATTERN_STAMPS;
  const effectiveContainer = adaptiveWatermarkSizing ? containerSize : { width: 960, height: 640 };

  const watermarkScaleBySize = useMemo(() => {
    const minSide = Math.min(effectiveContainer.width, effectiveContainer.height);
    if (minSide <= 220) return 1.22;
    if (minSide <= 320) return 1.14;
    if (minSide <= 480) return 1.08;
    return 1;
  }, [effectiveContainer.height, effectiveContainer.width]);
  const watermarkFontSize = useMemo(() => {
    const minSide = Math.min(effectiveContainer.width, effectiveContainer.height);
    if (minSide <= 180) return 8.2;
    if (minSide <= 260) return 9.1;
    if (minSide <= 360) return 9.9;
    if (minSide <= 520) return 10.5;
    if (minSide <= 760) return 11.2;
    if (minSide <= 1080) return 12.2;
    return 13.2;
  }, [effectiveContainer.height, effectiveContainer.width]);
  const badgeFontSize = useMemo(() => {
    const minSide = Math.min(effectiveContainer.width, effectiveContainer.height);
    if (minSide <= 220) return 8.2;
    if (minSide <= 360) return 8.8;
    if (minSide <= 560) return 9.6;
    if (minSide <= 860) return 10.4;
    return 11.2;
  }, [effectiveContainer.height, effectiveContainer.width]);
  const badgeLineWidth = useMemo(() => {
    return Math.round(Math.max(10, Math.min(22, badgeFontSize * 1.6)));
  }, [badgeFontSize]);
  const badgeGap = useMemo(() => {
    return Math.max(4, Math.min(9, Math.round(badgeFontSize * 0.62)));
  }, [badgeFontSize]);
  const patternOpacityClass = forceVisible
    ? patternPreset === "sparse"
      ? "opacity-[0.18]"
      : "opacity-[0.26]"
    : hoverOnlyReveal
      ? "opacity-0"
      : isTouchLikeDevice
        ? patternPreset === "sparse"
          ? "opacity-[0.05]"
          : "opacity-[0.09]"
        : patternPreset === "sparse"
          ? "opacity-[0.07] group-active/guard:opacity-[0.14] group-hover/guard:opacity-[0.14]"
          : "opacity-[0.11] group-active/guard:opacity-[0.19] group-hover/guard:opacity-[0.19]";

  const badgeBaseClass =
    "absolute bottom-3 left-1/2 z-20 -translate-x-1/2 translate-y-1 opacity-0 transition-all duration-180 ease-out will-change-transform will-change-opacity pointer-events-none";
  const badgeVisibilityClass = hoverOnlyReveal
    ? forceVisible
      ? "translate-y-0 opacity-100"
      : ""
    : `group-active/guard:translate-y-0 group-active/guard:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 group-hover/guard:translate-y-0 group-hover/guard:opacity-100 ${
        forceVisible ? "translate-y-0 opacity-100" : ""
      }`;

  return (
    <div 
      ref={rootRef}
      className={`relative group/guard select-none ${className}`}
      onContextMenu={handleContextMenu}
      onDragStart={handleDragStart}
    >
      {/* 核心防护：透明遮罩层 */}
      <div 
        className="absolute inset-0 z-10 bg-transparent pointer-events-none"
        aria-hidden="true"
        title="Copyright Protected"
      />

      {/* 超淡签名纹理：低侵入、斜向重复 */}
      <div
        className={`absolute inset-0 z-[15] overflow-hidden pointer-events-none transition-opacity duration-220 ease-out ${patternOpacityClass}`}
        aria-hidden="true"
      >
        <div
          className="absolute -inset-[14%] font-medium italic tracking-[0.08em] text-white/72 [text-shadow:0_1px_4px_rgba(0,0,0,0.2)]"
          style={{ transform: `rotate(${PATTERN_ROTATION_DEG}deg)`, fontSize: `${watermarkFontSize}px` }}
        >
          {patternStamps.map((stamp, index) => (
            <span
              key={`${stamp.top}-${stamp.left}-${index}`}
              className="absolute whitespace-nowrap text-center"
              style={{
                top: `${stamp.top}%`,
                left: `${stamp.left}%`,
                opacity: stamp.opacity,
                transform: `translate(-50%, -50%) scale(${stamp.scale * watermarkScaleBySize})`,
              }}
            >
              {patternText}
            </span>
          ))}
        </div>
      </div>
      
      {/* 实际的图片组件 */}
      <div className="relative z-0 h-full w-full">
        {children}
      </div>
      
      {/* 可选：鼠标悬停时的版权提示 */}
      {showHoverBadge && !isTouchLikeDevice ? (
        <div
          className={`${badgeBaseClass} ${badgeVisibilityClass}`}
        >
          <span
            className="inline-flex items-center whitespace-nowrap font-serif font-medium italic tracking-[0.08em] text-white/72 [text-shadow:0_1px_8px_rgba(0,0,0,0.5)]"
            style={{ fontSize: `${badgeFontSize}px`, gap: `${badgeGap}px` }}
          >
            <span className="h-px bg-white/38" style={{ width: `${badgeLineWidth}px` }} aria-hidden="true" />
            <span aria-hidden="true">·</span>
            <span>{COPYRIGHT_BADGE_TEXT}</span>
            <span aria-hidden="true">·</span>
            <span className="h-px bg-white/38" style={{ width: `${badgeLineWidth}px` }} aria-hidden="true" />
          </span>
        </div>
      ) : null}
    </div>
  );
}
