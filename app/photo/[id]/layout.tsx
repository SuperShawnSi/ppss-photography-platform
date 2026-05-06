import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Photo",
};

export default function PhotoDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
