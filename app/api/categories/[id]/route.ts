import { NextResponse } from "next/server";
import { deleteCategory, updateCategory } from "@/lib/api/categories-handler";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json()) as {
    name: string;
    slug?: string;
    sortOrder?: number;
  };

  const supabase = await createClient();
  const { data: existing, error: existingError } = await supabase
    .from("categories")
    .select("id,name,slug,sort_order")
    .eq("id", id)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json({ error: "CATEGORY_UPDATE_FAILED" }, { status: 500 });
  }

  if (!existing) {
    return NextResponse.json({ error: "CATEGORY_NOT_FOUND" }, { status: 404 });
  }

  const normalizedName = (body.name ?? existing.name).trim();
  const baseSlug = normalizeSlug((body.slug ?? "").trim() || normalizedName);
  const slug = await resolveUniqueSlug(supabase, baseSlug, id);
  const sortOrder = Number.isInteger(body.sortOrder) ? Number(body.sortOrder) : (existing.sort_order ?? 0);

  const result = await updateCategory(id, { name: normalizedName, slug, sortOrder }, {
    requireAuth: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return user ? { user: { id: user.id } } : null;
    },
    patchCategory: async (categoryId) => {
      const { data, error } = await supabase
        .from("categories")
        .update({
          name: normalizedName,
          slug,
          sort_order: sortOrder,
        })
        .eq("id", categoryId)
        .select("id,name,slug,sort_order")
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: result.status });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const result = await deleteCategory(id, {
    requireAuth: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return user ? { user: { id: user.id } } : null;
    },
    removeCategory: async (categoryId) => {
      const { error } = await supabase.from("categories").delete().eq("id", categoryId);
      return !error;
    },
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.data, { status: result.status });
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
  categoryId: string,
): Promise<string> {
  const fallback = baseSlug || `collection-${Date.now()}`;
  const { data, error } = await supabase
    .from("categories")
    .select("id,slug")
    .ilike("slug", `${fallback}%`);

  if (error) throw error;

  const existing = new Set(
    (data ?? [])
      .filter((item) => item.id !== categoryId)
      .map((item) => String(item.slug)),
  );

  if (!existing.has(fallback)) {
    return fallback;
  }

  let counter = 2;
  while (existing.has(`${fallback}-${counter}`)) {
    counter += 1;
  }

  return `${fallback}-${counter}`;
}
