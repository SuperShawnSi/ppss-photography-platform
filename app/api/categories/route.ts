import { NextResponse } from "next/server";
import { createCategory, listCategories } from "@/lib/api/categories-handler";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const result = await listCategories({
    queryCategories: async () => {
      const { data: categories, error } = await supabase
        .from("categories")
        .select("id,name,slug,sort_order,cover_photo_id")
        .order("sort_order", { ascending: true });

      if (error) throw error;
      const { data: links, error: linkError } = await supabase
        .from("photo_collections")
        .select("photo_id,category_id");
      if (linkError) throw linkError;

      const counts = new Map<string, Set<string>>();
      for (const item of links ?? []) {
        const categoryId = item.category_id as string | null;
        const photoId = item.photo_id as string | null;
        if (!categoryId || !photoId) continue;
        const bucket = counts.get(categoryId) ?? new Set<string>();
        bucket.add(photoId);
        counts.set(categoryId, bucket);
      }

      return (categories ?? []).map((category) => ({
        ...category,
        photo_count: counts.get(category.id)?.size ?? 0,
      }));
    },
  });

  return NextResponse.json(result.data, { status: result.status });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name: string;
      slug?: string;
      sortOrder?: number;
    };

    const supabase = await createClient();
    const normalizedName = body.name?.trim() ?? "";
    const requestedSlug = (body.slug ?? "").trim();
    const baseSlug = normalizeSlug(requestedSlug || normalizedName);
    const resolvedSlug = await resolveUniqueSlug(supabase, baseSlug);
    const sortOrder = Number.isInteger(body.sortOrder) ? Number(body.sortOrder) : await getNextSortOrder(supabase);

    const result = await createCategory(
      {
        name: normalizedName,
        slug: resolvedSlug,
        sortOrder,
      },
      {
      requireAuth: async () => {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        return user ? { user: { id: user.id } } : null;
      },
      insertCategory: async () => {
        const { data, error } = await supabase
          .from("categories")
          .insert({ name: normalizedName, slug: resolvedSlug, sort_order: sortOrder })
          .select("id,name,slug,sort_order")
          .single();

        if (error) {
          throw new Error(mapCategoryDbError(error));
        }
        return data;
      },
    },
    );

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json(result.data, { status: result.status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "CATEGORY_CREATE_FAILED";
    const status = message === "CATEGORY_SLUG_ALREADY_EXISTS" ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

function mapCategoryDbError(error: { code?: string }): string {
  if (error.code === "23505") {
    return "CATEGORY_SLUG_ALREADY_EXISTS";
  }

  return "CATEGORY_CREATE_FAILED";
}

function normalizeSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function resolveUniqueSlug(
  supabase: Awaited<ReturnType<typeof createClient>>,
  baseSlug: string,
): Promise<string> {
  const fallback = baseSlug || `collection-${Date.now()}`;
  const { data, error } = await supabase
    .from("categories")
    .select("slug")
    .ilike("slug", `${fallback}%`);
  if (error) throw error;

  const existing = new Set((data ?? []).map((item) => String(item.slug)));
  if (!existing.has(fallback)) {
    return fallback;
  }

  let counter = 2;
  while (existing.has(`${fallback}-${counter}`)) {
    counter += 1;
  }
  return `${fallback}-${counter}`;
}

async function getNextSortOrder(supabase: Awaited<ReturnType<typeof createClient>>): Promise<number> {
  const { data, error } = await supabase
    .from("categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return ((data?.sort_order as number | null) ?? 0) + 1;
}
