import { describe, expect, it } from "vitest";
import { metadata } from "../../app/layout";

describe("seo metadata", () => {
  it("has title and description", () => {
    expect(metadata.title).toBe("Photography Portfolio");
    expect(metadata.description).toMatch(/photography/i);
  });

  it("has open graph metadata", () => {
    expect(metadata.openGraph?.title).toBe("Photography Portfolio");
    expect(metadata.openGraph?.type).toBe("website");
  });
});
