const DEFAULT_MARGIN_RATIO = 0.05;
const DEFAULT_NAME_FONT_RATIO = 0.03;
const DEFAULT_ACCENT_GAP_RATIO = 0.014;
const DEFAULT_ACCENT_LENGTH_RATIO = 0.07;
const DEFAULT_ACCENT_THICKNESS_RATIO = 0.0022;
const MIN_NAME_FONT_SIZE = 14;
const MIN_ACCENT_THICKNESS = 1;

export type WatermarkOptions = {
  text?: string;
  opacity?: number;
  color?: string;
};

export function drawWatermark(
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  width: number,
  height: number,
  options: WatermarkOptions = {},
) {
  const watermarkText = (options.text ?? "· @ Shawn Si ·").trim() || "· @ Shawn Si ·";
  const opacity = clamp(options.opacity ?? 0.56, 0, 1);
  const color = options.color ?? "#FFFFFF";
  const shortEdge = Math.min(width, height);

  const nameFontSize = Math.max(MIN_NAME_FONT_SIZE, Math.round(shortEdge * DEFAULT_NAME_FONT_RATIO));
  const margin = Math.round(height * DEFAULT_MARGIN_RATIO);
  const accentGap = Math.max(12, Math.round(width * DEFAULT_ACCENT_GAP_RATIO));
  const accentLength = Math.max(24, Math.round(width * DEFAULT_ACCENT_LENGTH_RATIO));
  const accentThickness = Math.max(MIN_ACCENT_THICKNESS, Math.round(shortEdge * DEFAULT_ACCENT_THICKNESS_RATIO));
  context.save();

  context.font = `italic 600 ${nameFontSize}px "Palatino Linotype", "Times New Roman", Georgia, serif`;
  context.textBaseline = "alphabetic";
  const textWidth = context.measureText(watermarkText).width;
  const centerX = width / 2;
  const textY = Math.max(nameFontSize + margin, height - margin);
  const textStartX = centerX - textWidth / 2;

  context.fillStyle = color;
  context.shadowColor = "rgba(0,0,0,0.36)";
  context.shadowBlur = Math.max(2, Math.round(nameFontSize * 0.3));
  context.globalAlpha = opacity;
  context.fillText(watermarkText, textStartX, textY);

  context.globalAlpha = clamp(opacity * 0.6, 0, 1);
  context.shadowBlur = 0;
  context.strokeStyle = color;
  context.lineCap = "round";
  context.lineWidth = accentThickness;
  const accentY = Math.round(textY - nameFontSize * 0.42) + 0.5;
  const leftAccentEnd = textStartX - accentGap;
  const leftAccentStart = leftAccentEnd - accentLength;
  const rightAccentStart = textStartX + textWidth + accentGap;
  const rightAccentEnd = rightAccentStart + accentLength;
  context.beginPath();
  context.moveTo(leftAccentStart, accentY);
  context.lineTo(leftAccentEnd, accentY);
  context.moveTo(rightAccentStart, accentY);
  context.lineTo(rightAccentEnd, accentY);
  context.stroke();

  context.restore();
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
