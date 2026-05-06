export function parseTagInput(input: string): string[] {
  const normalized = input.replace(/，/g, ",");
  return Array.from(
    new Set(
      normalized
        .split(/[,\s]+/u)
        .map((token) => token.trim())
        .filter(Boolean),
    ),
  );
}
