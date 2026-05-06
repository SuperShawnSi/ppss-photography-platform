import { redirect } from "next/navigation";

type CategoryDetailPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CategoryDetailPage({ params, searchParams }: CategoryDetailPageProps) {
  const { slug } = await params;
  const rawSearchParams = await searchParams;
  const rawFrom = Array.isArray(rawSearchParams.from) ? rawSearchParams.from[0] : rawSearchParams.from;
  const from = rawFrom === "categories" ? "categories" : "home";
  redirect(`/?category=${encodeURIComponent(slug)}&from=${encodeURIComponent(from)}`);
}
