import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { ScrollToTopOnMount } from "@/components/layout/ScrollToTopOnMount";
import { ArchiveSearchWorkspace } from "@/components/gallery/ArchiveSearchWorkspace";
import { fetchPublishedTagOptionsFromSupabase } from "@/lib/gallery/aggregate-search";
import { parseFilterSearchParams, type GalleryFilters } from "@/lib/gallery/filter-query";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Archive",
};

type CategoriesPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
};

type TagRow = {
  id: string;
  name: string;
  slug: string;
};

async function getArchiveData(): Promise<{ categories: CategoryRow[]; tags: TagRow[] }> {
  try {
    const supabase = await createClient();
    const [{ data: categories }, tagOptions] = await Promise.all([
      supabase.from("categories").select("id,name,slug").order("sort_order", { ascending: true }),
      fetchPublishedTagOptionsFromSupabase(supabase),
    ]);

    return {
      categories: (categories as CategoryRow[] | null) ?? [],
      tags: tagOptions.map((tag) => ({
        id: tag.id,
        name: tag.name,
        slug: tag.slug,
      })),
    };
  } catch {
    return { categories: [], tags: [] };
  }
}

async function ArchiveWorkspaceSection({ initialFilters }: { initialFilters: GalleryFilters }) {
  const { categories, tags } = await getArchiveData();
  return <ArchiveSearchWorkspace initialFilters={initialFilters} categories={categories} tags={tags} />;
}

export default async function CategoriesPage({ searchParams }: CategoriesPageProps) {
  const filters = parseFilterSearchParams(await searchParams);

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <ScrollToTopOnMount />
      <Navbar />

      <main className="mx-auto max-w-[1400px] w-full px-6 py-32 md:px-12 lg:px-20">
        <header className="mb-24 animate-fade-up">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-text-soft transition-colors duration-200">Digital Archive Index</p>
          <h1 className="mt-4 text-5xl md:text-7xl font-light italic leading-none tracking-tighter transition-colors duration-200">Collections</h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-24">
          <ArchiveWorkspaceSection initialFilters={filters} />
        </div>
      </main>

      <footer className="w-full border-t border-border bg-background px-4 py-10 md:px-12 lg:px-20">
        <div className="flex w-full items-center justify-start">
          <p className="text-text-soft text-[10px] font-bold tracking-widest uppercase transition-colors duration-200">
            © {new Date().getFullYear()} Shaowen Si (Shawn). All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
