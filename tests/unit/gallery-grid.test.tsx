import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GalleryGrid } from "../../components/gallery/GalleryGrid";

vi.mock("next/image", () => ({
  default: ({ blurDataURL, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { blurDataURL?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={props.alt ?? ""} data-blur={blurDataURL ? "1" : "0"} />
  ),
}));

describe("GalleryGrid", () => {
  it("renders photo cards", () => {
    render(
      <GalleryGrid
        photos={[
          {
            id: "p1",
            title: "Sunset",
            src: "https://cdn.example.com/p1.webp",
            blurDataURL: "data:image/jpeg;base64,abc",
            width: 1200,
            height: 800,
          },
        ]}
      />,
    );

    expect(screen.getByText("Sunset")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Sunset" })).toBeInTheDocument();
  });
});
