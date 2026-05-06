"use client";

import { useCallback, useState } from "react";
import { CategoryForm } from "@/components/admin/CategoryForm";
import { CategoryTable } from "@/components/admin/CategoryTable";

type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  sort_order?: number;
  photo_count?: number;
};

export function CategoryManager({ initialItems }: { initialItems: CategoryItem[] }) {
  const [items, setItems] = useState<CategoryItem[]>(initialItems);

  const loadCategories = useCallback(async () => {
    const response = await fetch("/api/categories");
    if (!response.ok) {
      setItems([]);
      return;
    }

    const payload = (await response.json()) as { items?: CategoryItem[] };
    setItems(payload.items ?? []);
  }, []);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Manage Collections</h1>
        <p className="mt-2 text-sm text-gray-600">
          Group photos by trip or period, like “Gold Coast” or “National Day Journey”.
        </p>
      </div>

      <CategoryForm onSaved={() => void loadCategories()} />
      <CategoryTable items={items} onChanged={() => void loadCategories()} />
    </section>
  );
}
