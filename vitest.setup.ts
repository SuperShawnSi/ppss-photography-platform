import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

vi.mock("next/font/google", () => {
  const mockFont = () => ({ className: "", style: {}, variable: "" });
  return {
    JetBrains_Mono: mockFont,
    Newsreader: mockFont,
    Noto_Sans: mockFont,
  };
});
