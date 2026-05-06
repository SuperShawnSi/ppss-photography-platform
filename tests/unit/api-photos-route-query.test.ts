import { beforeEach, describe, expect, it, vi } from "vitest";

const createClientMock = vi.fn();
const listPhotosMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

vi.mock("@/lib/api/photos-handler", () => ({
  listPhotos: listPhotosMock,
}));

describe("GET /api/photos query parsing", () => {
  beforeEach(() => {
    createClientMock.mockReset();
    listPhotosMock.mockReset();

    createClientMock.mockResolvedValue({});
    listPhotosMock.mockResolvedValue({
      status: 200,
      data: { items: [], page: 1, pageSize: 20 },
    });
  });

  it("parses aggregate query params and forwards normalized filters", async () => {
    const { GET } = await import("../../app/api/photos/route");

    const request = new Request(
      "http://localhost/api/photos?page=2&pageSize=24&q=night&category=tokyo&tag=street&tag=moody&focalMin=35&focalMax=85&apertureMin=1.4&apertureMax=4&sort=oldest",
    );

    await GET(request);

    expect(listPhotosMock).toHaveBeenCalledTimes(1);
    expect(listPhotosMock.mock.calls[0]?.[0]).toEqual({
      page: 2,
      pageSize: 24,
      categorySlug: "tokyo",
      search: "night",
      publicOnly: true,
      tags: ["street", "moody"],
      focalMin: 35,
      focalMax: 85,
      apertureMin: 1.4,
      apertureMax: 4,
      sort: "oldest",
    });
  });

  it("falls back to safe defaults for invalid params", async () => {
    const { GET } = await import("../../app/api/photos/route");

    const request = new Request(
      "http://localhost/api/photos?page=0&pageSize=-1&search=legacy&focalMin=abc&apertureMax=xyz&sort=random",
    );

    await GET(request);

    expect(listPhotosMock).toHaveBeenCalledTimes(1);
    expect(listPhotosMock.mock.calls[0]?.[0]).toEqual({
      page: 1,
      pageSize: 20,
      categorySlug: undefined,
      search: "legacy",
      publicOnly: true,
      tags: undefined,
      focalMin: undefined,
      focalMax: undefined,
      apertureMin: undefined,
      apertureMax: undefined,
      sort: "newest",
    });
  });
});
