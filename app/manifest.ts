import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PP@SS",
    short_name: "PP@SS",
    description: "Photography Portfolio by Shawn Si",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f7f8",
    theme_color: "#111921",
    icons: [
      {
        src: "/icons/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
