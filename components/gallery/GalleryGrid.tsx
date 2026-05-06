import { PhotoCard } from "./PhotoCard";

type GalleryPhoto = {
  id: string;
  title: string;
  src: string;
  blurDataURL?: string;
  width: number;
  height: number;
};

export function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-6">
      {photos.map((photo, index) => {
        const pattern = index % 7;
        const spanClass =
          pattern === 0
            ? "xl:col-span-4"
            : pattern === 1 || pattern === 4
              ? "xl:col-span-2"
              : pattern === 2
                ? "xl:col-span-3"
                : pattern === 3
                  ? "xl:col-span-3"
                  : pattern === 5
                    ? "xl:col-span-2"
                    : "xl:col-span-4";
        return (
          <div key={photo.id} className={spanClass}>
            <PhotoCard photo={photo} />
          </div>
        );
      })}
    </div>
  );
}
