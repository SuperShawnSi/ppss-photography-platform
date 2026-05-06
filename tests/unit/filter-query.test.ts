import { describe, expect, it } from "vitest";
import {
  buildFilterHref,
  parseFilterSearchParams,
} from "../../lib/gallery/filter-query";

describe("filter query helpers", () => {
  it("parses query params into normalized filters", () => {
    const filters = parseFilterSearchParams({
      category: "tokyo",
      q: "night",
      tag: ["street", "moody", ""],
      focalMin: "35",
      focalMax: "85",
      apertureMin: "1.4",
      apertureMax: "4",
      sort: "oldest",
    });

    expect(filters).toEqual({
      category: "tokyo",
      q: "night",
      tags: ["street", "moody"],
      focalMin: 35,
      focalMax: 85,
      apertureMin: 1.4,
      apertureMax: 4,
      sort: "oldest",
    });
  });

  it("falls back to defaults for invalid params", () => {
    const filters = parseFilterSearchParams({
      q: "",
      focalMin: "x",
      sort: "random",
    });

    expect(filters).toEqual({
      category: undefined,
      q: undefined,
      tags: [],
      focalMin: undefined,
      focalMax: undefined,
      apertureMin: undefined,
      apertureMax: undefined,
      sort: undefined,
    });
  });

  it("builds href while supporting add/remove tags", () => {
    const href = buildFilterHref(
      {
        category: "tokyo",
        q: "night",
        tags: ["street"],
        sort: undefined,
      },
      { tags: ["street", "moody"] },
    );

    expect(href).toBe("/?category=tokyo&q=night&tag=street&tag=moody");

    const removed = buildFilterHref(
      {
        category: "tokyo",
        q: "night",
        tags: ["street", "moody"],
        sort: undefined,
      },
      { tags: ["street"] },
    );

    expect(removed).toBe("/?category=tokyo&q=night&tag=street");
  });
});
