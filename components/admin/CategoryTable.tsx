"use client";

import { useEffect, useMemo, useState } from "react";

type CategoryItem = {
  id: string;
  name: string;
  slug: string;
  sort_order?: number;
  photo_count?: number;
};

export function CategoryTable({
  items,
  onChanged,
}: {
  items: CategoryItem[];
  onChanged?: () => void;
}) {
  const [rows, setRows] = useState(items);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");

  useEffect(() => {
    setRows(items);
  }, [items]);

  const editingItem = useMemo(
    () => rows.find((item) => item.id === editingId) ?? null,
    [rows, editingId],
  );

  function openEdit(item: CategoryItem) {
    setEditingId(item.id);
    setNameDraft(item.name);
    setError(null);
  }

  function closeEdit() {
    setEditingId(null);
    setNameDraft("");
    setError(null);
  }

  async function saveEdit() {
    if (!editingItem) return;

    setPendingId(editingItem.id);
    setError(null);

    try {
      const response = await fetch(`/api/categories/${editingItem.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: nameDraft.trim() }),
      });

      if (!response.ok) {
        throw new Error("更新合集失败");
      }

      const payload = (await response.json()) as {
        id: string;
        name: string;
        slug: string;
        sort_order?: number;
      };

      setRows((current) =>
        current.map((item) =>
          item.id === editingItem.id
            ? {
                ...item,
                name: payload.name ?? nameDraft,
                slug: payload.slug ?? item.slug,
                sort_order: payload.sort_order ?? item.sort_order,
              }
            : item,
        ),
      );

      closeEdit();
      onChanged?.();
    } catch (updateError) {
      const message = updateError instanceof Error ? updateError.message : "更新合集失败";
      setError(message);
    } finally {
      setPendingId(null);
    }
  }

  async function remove(item: CategoryItem) {
    if (!window.confirm(`Delete collection "${item.name}"?`)) {
      return;
    }

    setPendingId(item.id);
    setError(null);

    try {
      const response = await fetch(`/api/categories/${item.id}`, { method: "DELETE" });
      if (!response.ok) {
        throw new Error("删除合集失败");
      }

      setRows((current) => current.filter((row) => row.id !== item.id));
      onChanged?.();
    } catch (removeError) {
      const message = removeError instanceof Error ? removeError.message : "删除合集失败";
      setError(message);
    } finally {
      setPendingId(null);
    }
  }

  if (!rows.length) {
    return <p className="text-sm text-gray-600">No collections found.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
          <thead>
            <tr>
              <th className="px-4 py-3 font-semibold text-gray-700">Collection</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Slug</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Photos</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{item.name}</p>
                </td>
                <td className="px-4 py-3 text-gray-500">{item.slug}</td>
                <td className="px-4 py-3 text-gray-700">{item.photo_count ?? 0}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      disabled={pendingId === item.id}
                      className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 disabled:opacity-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(item)}
                      disabled={pendingId === item.id}
                      className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-700 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingItem ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            onClick={closeEdit}
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-gray-200 bg-white p-5 shadow-2xl">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Edit Collection</h2>
              <p className="text-xs text-gray-500">Slug will auto-update from name.</p>
            </div>
            <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
              Collection Name
              <input
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
              />
            </label>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void saveEdit()}
                disabled={pendingId === editingItem.id}
                className="rounded bg-gray-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={closeEdit}
                className="rounded border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
