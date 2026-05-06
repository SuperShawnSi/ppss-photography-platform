import { CategoryManager } from "@/components/admin/CategoryManager";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Admin Collections",
};

type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  sort_order?: number;
  photo_count?: number;
};

async function getInitialCategories(): Promise<CategoryItem[]> {
  try {
    const supabase = await createClient();
    const { data: categories, error } = await supabase
      .from("categories")
      .select("id,name,slug,sort_order")
      .order("sort_order", { ascending: true });
    if (error) return [];

    const { data: photos, error: photoError } = await supabase
      .from("photos")
      .select("category_id")
      .not("category_id", "is", null);
    if (photoError) return [];

    const counts = new Map<string, number>();
    for (const item of photos ?? []) {
      const categoryId = item.category_id as string | null;
      if (!categoryId) continue;
      counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1);
    }

    return (categories ?? []).map((item) => ({
      ...item,
      photo_count: counts.get(item.id) ?? 0,
    }));
  } catch {
    return [];
  }
}

export default async function AdminCollectionsPage() {
  const initialItems = await getInitialCategories();
  return <CategoryManager initialItems={initialItems} />;
}
