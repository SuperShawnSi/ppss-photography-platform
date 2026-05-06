export type ThemeMode = "light" | "dark";

export const THEME_COOKIE_NAME = "theme";

export function normalizeTheme(value: string | undefined | null): ThemeMode | undefined {
  if (value === "light" || value === "dark") {
    return value;
  }
  return undefined;
}
