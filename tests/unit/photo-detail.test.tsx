import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhotoDetail } from "../../components/photo/PhotoDetail";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  })),
});

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal("ResizeObserver", MockResizeObserver);

afterEach(() => {
  cleanup();
});

vi.mock("next/image", () => ({
  default: ({
    blurDataURL,
    priority,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { blurDataURL?: string; priority?: boolean }) => {
    void priority;
    return (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={props.alt ?? ""} data-blur={blurDataURL ? "1" : "0"} />
    );
  },
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={typeof href === "string" ? href : ""} {...props}>
      {children}
    </a>
  ),
}));

describe("PhotoDetail", () => {
  it("renders image and exif fields", () => {
    render(
      <PhotoDetail
        photo={{
          id: "p1",
          title: "Golden Hour",
          src: "https://cdn.example.com/p1.webp",
          blurDataURL: "data:image/jpeg;base64,abc",
          width: 1200,
          height: 800,
          exif: {
            make: "Sony",
            model: "ILCE-7M4",
            lens: "FE 85mm F1.8",
            focalLength: "85.2mm",
            aperture: "f/1.8",
            shutterSpeed: "1/500s",
            iso: 3200,
          },
          location: "Tokyo, JP",
          tags: [{ id: "t1", name: "street", slug: "street" }],
        }}
      />,
    );

    expect(screen.getByRole("img", { name: "Golden Hour" })).toBeInTheDocument();
    expect(screen.getByText("ILCE-7M4")).toBeInTheDocument();
    expect(screen.getByText("f/1.8")).toBeInTheDocument();
    expect(screen.getByText("85mm")).toBeInTheDocument();
    expect(screen.getByText("1/500s")).toBeInTheDocument();
    expect(screen.getByText("Tokyo, JP")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "#street" })).toHaveAttribute("href", "/?tag=street");
  });

  it("keeps the detail scene hidden until reveal is allowed", () => {
    const { rerender } = render(
      <PhotoDetail
        isRevealed={false}
        photo={{
          id: "p1",
          title: "Golden Hour",
          src: "https://cdn.example.com/p1.webp",
          width: 1200,
          height: 800,
          exif: {},
        }}
      />,
    );

    const scene = screen.getByTestId("photo-detail-scene");
    expect(scene).toHaveClass("opacity-0");
    expect(scene).toHaveClass("pointer-events-none");
    expect(scene).not.toHaveClass("animate-fade-up");

    rerender(
      <PhotoDetail
        isRevealed
        photo={{
          id: "p1",
          title: "Golden Hour",
          src: "https://cdn.example.com/p1.webp",
          width: 1200,
          height: 800,
          exif: {},
        }}
      />,
    );

    expect(screen.getByTestId("photo-detail-scene")).toHaveClass("animate-fade-up");
    expect(screen.getByTestId("photo-detail-scene")).not.toHaveClass("opacity-0");
  });
});
