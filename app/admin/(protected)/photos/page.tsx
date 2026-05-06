import { PhotoTable } from "@/components/admin/PhotoTable";
import { buildPublicThumbnailUrl } from "@/lib/r2/thumbnail-url";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Admin Photos",
};

type CategoryItem = {
  id: string;
  name: string;
};

type PhotoTag = {
  id: string;
  name: string;
  slug: string;
};

type PhotoItem = {
  id: string;
  title: string;
  description: string;
  location: string;
  category_id: string;
  is_published: boolean;
  thumbnail_url: string | null;
  tags: PhotoTag[];
  collections: CategoryItem[];
  make?: string;
  model?: string;
  lens?: string;
  focal_length?: string;
  aperture?: string;
  shutter_speed?: string;
  iso?: number | null;
  taken_at?: string;
};

async function getInitialPhotos(pageSize: number): Promise<{ items: PhotoItem[]; total: number }> {
  try {
    const supabase = await createClient();

    const { data: photos, error, count } = await supabase
      .from("photos")
      .select(
        "id,title,description,location,category_id,is_published,r2_key,thumbnail_key,make,model,lens,focal_length,aperture,shutter_speed,iso,taken_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(0, pageSize - 1);

    if (error) return { items: [], total: 0 };

    const ids = (photos ?? []).map((item) => item.id);
    const { data: tagLinks } = await supabase
      .from("photo_tags")
      .select("photo_id,tags(id,name,slug)")
      .in("photo_id", ids);

    const tagsByPhotoId = new Map<string, PhotoTag[]>();
    for (const link of (tagLinks ?? []) as Array<{
      photo_id: string;
      tags: PhotoTag | PhotoTag[] | null;
    }>) {
      const existing = tagsByPhotoId.get(link.photo_id) ?? [];
      const next = !link.tags ? [] : Array.isArray(link.tags) ? link.tags : [link.tags];
      tagsByPhotoId.set(link.photo_id, [...existing, ...next]);
    }

    const { data: collectionLinks } = await supabase
      .from("photo_collections")
      .select("photo_id,categories(id,name,slug)")
      .in("photo_id", ids);

    const collectionsByPhotoId = new Map<string, CategoryItem[]>();
    for (const link of (collectionLinks ?? []) as Array<{
      photo_id: string;
      categories: CategoryItem | CategoryItem[] | null;
    }>) {
      const existing = collectionsByPhotoId.get(link.photo_id) ?? [];
      const next = !link.categories
        ? []
        : Array.isArray(link.categories)
          ? link.categories
          : [link.categories];
      collectionsByPhotoId.set(link.photo_id, [...existing, ...next]);
    }

    const items: PhotoItem[] = (photos ?? []).map((row) => {
      const previewKey = row.thumbnail_key || row.r2_key;
      const thumbnailUrl = buildPublicThumbnailUrl(previewKey);
      return {
        id: row.id,
        title: row.title ?? "Untitled",
        description: row.description ?? "",
        location: row.location ?? "",
        category_id: row.category_id ?? "",
        is_published: Boolean(row.is_published),
        thumbnail_url: thumbnailUrl,
        tags: tagsByPhotoId.get(row.id) ?? [],
        collections: collectionsByPhotoId.get(row.id) ?? [],
        make: row.make ?? "",
        model: row.model ?? "",
        lens: row.lens ?? "",
        focal_length: row.focal_length ?? "",
        aperture: row.aperture ?? "",
        shutter_speed: row.shutter_speed ?? "",
        iso: row.iso ?? null,
        taken_at: row.taken_at ?? "",
      };
    });

    let total = count ?? items.length;
    if (count === null) {
      const { count: fallbackCount } = await supabase
        .from("photos")
        .select("id", { count: "exact", head: true });
      total = fallbackCount ?? total;
    }

    return { items, total };
  } catch {
    return { items: [], total: 0 };
  }
}

async function getCategories(): Promise<CategoryItem[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id,name")
      .order("sort_order", { ascending: true });
    if (error) return [];
    return (data ?? []).map((item) => ({ id: item.id, name: item.name }));
  } catch {
    return [];
  }
}

export default async function AdminPhotosPage() {
  const pageSize = 12;
  const [{ items, total }, categories] = await Promise.all([getInitialPhotos(pageSize), getCategories()]);

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold text-gray-900">Manage Photos</h1>
      <p className="text-sm text-gray-600">
        Search, paginate and batch-assign photos into collections.
      </p>
      <PhotoTable items={items} categories={categories} initialTotal={total} pageSize={pageSize} />
    </section>
  );
}
