"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { parseTagInput } from "@/lib/tags/parse-tag-input";

type PhotoTag = {
  id: string;
  name: string;
  slug: string;
};

type CategoryItem = {
  id: string;
  name: string;
  slug?: string;
};

type PhotoItem = {
  id: string;
  title: string;
  description?: string;
  location?: string;
  category_id?: string;
  is_published?: boolean;
  thumbnail_url?: string | null;
  tags?: PhotoTag[];
  collections?: CategoryItem[];
  make?: string;
  model?: string;
  lens?: string;
  focal_length?: string;
  aperture?: string;
  shutter_speed?: string;
  iso?: number | null;
  taken_at?: string | null;
};

type EditForm = {
  title: string;
  description: string;
  location: string;
  collectionIds: string[];
  tagsInput: string;
  make: string;
  model: string;
  lens: string;
  focalLength: string;
  aperture: string;
  shutterSpeed: string;
  iso: string;
  takenAtLocal: string;
  takenAtOffset: string;
};

type ExifClipboardPayload = {
  make: string;
  model: string;
  lens: string;
  focalLength: string;
  aperture: string;
  shutterSpeed: string;
  iso: string;
  takenAtLocal: string;
  takenAtOffset: string;
};

type MetadataClipboardPayload = {
  title: string;
  description: string;
  location: string;
  collectionIds: string[];
  tagsInput: string;
};

type CombinedClipboardPayload = {
  type: "pp_admin_modal_all_v1";
  metadata: MetadataClipboardPayload;
  exif: ExifClipboardPayload;
};

const TIMEZONE_OFFSET_OPTIONS = [
  "-12:00",
  "-11:00",
  "-10:00",
  "-09:30",
  "-09:00",
  "-08:00",
  "-07:00",
  "-06:00",
  "-05:00",
  "-04:00",
  "-03:30",
  "-03:00",
  "-02:00",
  "-01:00",
  "+00:00",
  "+01:00",
  "+02:00",
  "+03:00",
  "+03:30",
  "+04:00",
  "+04:30",
  "+05:00",
  "+05:30",
  "+05:45",
  "+06:00",
  "+06:30",
  "+07:00",
  "+08:00",
  "+08:45",
  "+09:00",
  "+09:30",
  "+10:00",
  "+10:30",
  "+11:00",
  "+12:00",
  "+12:45",
  "+13:00",
  "+14:00",
] as const;

const EXIF_CLIPBOARD_STORAGE_KEY = "pp_admin_exif_clipboard_v1";
const METADATA_CLIPBOARD_STORAGE_KEY = "pp_admin_metadata_clipboard_v1";
const COMBINED_CLIPBOARD_STORAGE_KEY = "pp_admin_combined_clipboard_v1";

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function getLocalOffsetString(date: Date = new Date()) {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absoluteMinutes / 60);
  const minutes = absoluteMinutes % 60;
  return `${sign}${pad2(hours)}:${pad2(minutes)}`;
}

function formatLocalDateTime(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function deriveDateTakenFields(takenAt?: string | null) {
  if (!takenAt) {
    return {
      takenAtLocal: "",
      takenAtOffset: getLocalOffsetString(),
    };
  }

  const parsed = new Date(takenAt);
  if (Number.isNaN(parsed.getTime())) {
    return {
      takenAtLocal: "",
      takenAtOffset: getLocalOffsetString(),
    };
  }

  return {
    takenAtLocal: formatLocalDateTime(parsed),
    takenAtOffset: getLocalOffsetString(parsed),
  };
}

function normalizeTakenAtToIso(localValue: string, offsetValue: string) {
  const trimmedLocal = localValue.trim();
  if (!trimmedLocal) return "";

  const normalizedOffset = /^[+-]\d{2}:\d{2}$/.test(offsetValue) ? offsetValue : "+00:00";
  const normalizedLocal = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmedLocal) ? `${trimmedLocal}:00` : trimmedLocal;
  const parsed = new Date(`${normalizedLocal}${normalizedOffset}`);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toISOString();
}

function toExifClipboardPayload(form: EditForm): ExifClipboardPayload {
  return {
    make: form.make,
    model: form.model,
    lens: form.lens,
    focalLength: form.focalLength,
    aperture: form.aperture,
    shutterSpeed: form.shutterSpeed,
    iso: form.iso,
    takenAtLocal: form.takenAtLocal,
    takenAtOffset: form.takenAtOffset,
  };
}

function toMetadataClipboardPayload(form: EditForm): MetadataClipboardPayload {
  return {
    title: form.title,
    description: form.description,
    location: form.location,
    collectionIds: [...form.collectionIds],
    tagsInput: form.tagsInput,
  };
}

function toCombinedClipboardPayload(form: EditForm): CombinedClipboardPayload {
  return {
    type: "pp_admin_modal_all_v1",
    metadata: toMetadataClipboardPayload(form),
    exif: toExifClipboardPayload(form),
  };
}

function parseExifClipboardPayload(raw: string): ExifClipboardPayload | null {
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ExifClipboardPayload>;
    if (!parsed || typeof parsed !== "object") return null;
    if (
      typeof parsed.make !== "string" ||
      typeof parsed.model !== "string" ||
      typeof parsed.lens !== "string" ||
      typeof parsed.focalLength !== "string" ||
      typeof parsed.aperture !== "string" ||
      typeof parsed.shutterSpeed !== "string" ||
      typeof parsed.iso !== "string" ||
      typeof parsed.takenAtLocal !== "string" ||
      typeof parsed.takenAtOffset !== "string"
    ) {
      return null;
    }
    return {
      make: parsed.make,
      model: parsed.model,
      lens: parsed.lens,
      focalLength: parsed.focalLength,
      aperture: parsed.aperture,
      shutterSpeed: parsed.shutterSpeed,
      iso: parsed.iso,
      takenAtLocal: parsed.takenAtLocal,
      takenAtOffset: parsed.takenAtOffset,
    };
  } catch {
    return null;
  }
}

function parseMetadataClipboardPayload(raw: string): MetadataClipboardPayload | null {
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<MetadataClipboardPayload>;
    if (!parsed || typeof parsed !== "object") return null;
    if (
      typeof parsed.title !== "string" ||
      typeof parsed.description !== "string" ||
      typeof parsed.location !== "string" ||
      !Array.isArray(parsed.collectionIds) ||
      parsed.collectionIds.some((item) => typeof item !== "string") ||
      typeof parsed.tagsInput !== "string"
    ) {
      return null;
    }
    return {
      title: parsed.title,
      description: parsed.description,
      location: parsed.location,
      collectionIds: [...parsed.collectionIds],
      tagsInput: parsed.tagsInput,
    };
  } catch {
    return null;
  }
}

function parseCombinedClipboardPayload(raw: string): CombinedClipboardPayload | null {
  if (!raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CombinedClipboardPayload>;
    if (!parsed || typeof parsed !== "object" || parsed.type !== "pp_admin_modal_all_v1") {
      return null;
    }
    const metadata = parseMetadataClipboardPayload(JSON.stringify(parsed.metadata ?? {}));
    const exif = parseExifClipboardPayload(JSON.stringify(parsed.exif ?? {}));
    if (!metadata || !exif) return null;
    return {
      type: "pp_admin_modal_all_v1",
      metadata,
      exif,
    };
  } catch {
    return null;
  }
}

export function PhotoTable({
  items,
  categories = [],
  initialTotal = 0,
  pageSize = 24,
}: {
  items: PhotoItem[];
  categories?: CategoryItem[];
  initialTotal?: number;
  pageSize?: number;
}) {
  const [rows, setRows] = useState(items);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(initialTotal || items.length);
  const [searchDraft, setSearchDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [bulkCollectionId, setBulkCollectionId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [exifClipboardMessage, setExifClipboardMessage] = useState<string | null>(null);
  const [metadataClipboardMessage, setMetadataClipboardMessage] = useState<string | null>(null);
  const [combinedClipboardMessage, setCombinedClipboardMessage] = useState<string | null>(null);

  const editingItem = useMemo(
    () => rows.find((row) => row.id === editingId) ?? null,
    [rows, editingId],
  );

  useEffect(() => {
    if (!editingItem) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [editingItem]);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  async function loadPage(nextPage: number, query: string, excludeCollectionId?: string) {
    setLoading(true);
    setActionError(null);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: String(pageSize),
      });
      if (query.trim()) {
        params.set("q", query.trim());
      }
      if (excludeCollectionId) {
        params.set("excludeCollectionId", excludeCollectionId);
      }

      const response = await fetch(`/api/admin/photos?${params.toString()}`);
      if (!response.ok) {
        throw new Error("加载照片列表失败");
      }
      const payload = (await response.json()) as {
        items?: PhotoItem[];
        total?: number;
      };
      setRows(payload.items ?? []);
      setTotal(payload.total ?? 0);
      setPage(nextPage);
    } catch (error) {
      const message = error instanceof Error ? error.message : "加载照片列表失败";
      setActionError(message);
    } finally {
      setLoading(false);
    }
  }

  function openEdit(item: PhotoItem) {
    const takenAtFields = deriveDateTakenFields(item.taken_at);
    setEditingId(item.id);
    setEditForm({
      title: item.title ?? "",
      description: item.description ?? "",
      location: item.location ?? "",
      collectionIds: (item.collections ?? []).map((collection) => collection.id),
      tagsInput: (item.tags ?? []).map((tag) => tag.name).join(", "),
      make: item.make ?? "",
      model: item.model ?? "",
      lens: item.lens ?? "",
      focalLength: item.focal_length ?? "",
      aperture: item.aperture ?? "",
      shutterSpeed: item.shutter_speed ?? "",
      iso: typeof item.iso === "number" ? String(item.iso) : "",
      takenAtLocal: takenAtFields.takenAtLocal,
      takenAtOffset: takenAtFields.takenAtOffset,
    });
    setActionError(null);
    setExifClipboardMessage(null);
    setMetadataClipboardMessage(null);
    setCombinedClipboardMessage(null);
  }

  function closeEdit() {
    setEditingId(null);
    setEditForm(null);
    setActionError(null);
    setExifClipboardMessage(null);
    setMetadataClipboardMessage(null);
    setCombinedClipboardMessage(null);
  }

  async function readClipboardText() {
    if (navigator.clipboard?.readText) {
      try {
        return await navigator.clipboard.readText();
      } catch {
        return "";
      }
    }
    return "";
  }

  async function copyExif() {
    if (!editForm) return;
    const payload = JSON.stringify(toExifClipboardPayload(editForm));

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(EXIF_CLIPBOARD_STORAGE_KEY, payload);
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      }
      setActionError(null);
      setExifClipboardMessage("EXIF copied.");
      setCombinedClipboardMessage(null);
    } catch {
      setActionError("复制 EXIF 失败");
      setExifClipboardMessage(null);
    }
  }

  async function pasteExif() {
    try {
      const raw = await readClipboardText();
      let parsed = parseExifClipboardPayload(raw);
      if (!parsed) {
        const combined = parseCombinedClipboardPayload(raw);
        parsed = combined?.exif ?? null;
      }
      if (!parsed && typeof window !== "undefined") {
        const localRaw = window.localStorage.getItem(EXIF_CLIPBOARD_STORAGE_KEY) ?? "";
        parsed = parseExifClipboardPayload(localRaw);
        if (!parsed) {
          const localCombinedRaw = window.localStorage.getItem(COMBINED_CLIPBOARD_STORAGE_KEY) ?? "";
          const combined = parseCombinedClipboardPayload(localCombinedRaw);
          parsed = combined?.exif ?? null;
        }
      }

      if (!parsed) {
        setActionError("未找到可粘贴的 EXIF 信息");
        setExifClipboardMessage(null);
        return;
      }

      setEditForm((current) =>
        current
          ? {
              ...current,
              make: parsed.make,
              model: parsed.model,
              lens: parsed.lens,
              focalLength: parsed.focalLength,
              aperture: parsed.aperture,
              shutterSpeed: parsed.shutterSpeed,
              iso: parsed.iso,
              takenAtLocal: parsed.takenAtLocal,
              takenAtOffset: parsed.takenAtOffset,
            }
          : current,
      );
      setActionError(null);
      setExifClipboardMessage("EXIF pasted.");
      setCombinedClipboardMessage(null);
    } catch {
      setActionError("粘贴 EXIF 失败");
      setExifClipboardMessage(null);
    }
  }

  async function copyMetadata() {
    if (!editForm) return;
    const payload = JSON.stringify(toMetadataClipboardPayload(editForm));

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(METADATA_CLIPBOARD_STORAGE_KEY, payload);
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      }
      setActionError(null);
      setMetadataClipboardMessage("Metadata copied.");
      setCombinedClipboardMessage(null);
    } catch {
      setActionError("复制 Metadata 失败");
      setMetadataClipboardMessage(null);
    }
  }

  async function pasteMetadata() {
    try {
      const raw = await readClipboardText();
      let parsed = parseMetadataClipboardPayload(raw);
      if (!parsed) {
        const combined = parseCombinedClipboardPayload(raw);
        parsed = combined?.metadata ?? null;
      }

      if (!parsed && typeof window !== "undefined") {
        const localRaw = window.localStorage.getItem(METADATA_CLIPBOARD_STORAGE_KEY) ?? "";
        parsed = parseMetadataClipboardPayload(localRaw);
        if (!parsed) {
          const localCombinedRaw = window.localStorage.getItem(COMBINED_CLIPBOARD_STORAGE_KEY) ?? "";
          const combined = parseCombinedClipboardPayload(localCombinedRaw);
          parsed = combined?.metadata ?? null;
        }
      }

      if (!parsed) {
        setActionError("未找到可粘贴的 Metadata 信息");
        setMetadataClipboardMessage(null);
        return;
      }

      setEditForm((current) =>
        current
          ? {
              ...current,
              title: parsed.title,
              description: parsed.description,
              location: parsed.location,
              collectionIds: [...parsed.collectionIds],
              tagsInput: parsed.tagsInput,
            }
          : current,
      );
      setActionError(null);
      setMetadataClipboardMessage("Metadata pasted.");
      setCombinedClipboardMessage(null);
    } catch {
      setActionError("粘贴 Metadata 失败");
      setMetadataClipboardMessage(null);
    }
  }

  async function copyAll() {
    if (!editForm) return;
    const payload = JSON.stringify(toCombinedClipboardPayload(editForm));

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(COMBINED_CLIPBOARD_STORAGE_KEY, payload);
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      }
      setActionError(null);
      setCombinedClipboardMessage("Metadata + EXIF copied.");
    } catch {
      setActionError("复制全部信息失败");
      setCombinedClipboardMessage(null);
    }
  }

  async function pasteAll() {
    try {
      const raw = await readClipboardText();
      let parsed = parseCombinedClipboardPayload(raw);

      if (!parsed && typeof window !== "undefined") {
        const localRaw = window.localStorage.getItem(COMBINED_CLIPBOARD_STORAGE_KEY) ?? "";
        parsed = parseCombinedClipboardPayload(localRaw);
      }

      if (!parsed) {
        setActionError("未找到可粘贴的 Metadata + EXIF 信息");
        setCombinedClipboardMessage(null);
        return;
      }

      setEditForm((current) =>
        current
          ? {
              ...current,
              title: parsed.metadata.title,
              description: parsed.metadata.description,
              location: parsed.metadata.location,
              collectionIds: [...parsed.metadata.collectionIds],
              tagsInput: parsed.metadata.tagsInput,
              make: parsed.exif.make,
              model: parsed.exif.model,
              lens: parsed.exif.lens,
              focalLength: parsed.exif.focalLength,
              aperture: parsed.exif.aperture,
              shutterSpeed: parsed.exif.shutterSpeed,
              iso: parsed.exif.iso,
              takenAtLocal: parsed.exif.takenAtLocal,
              takenAtOffset: parsed.exif.takenAtOffset,
            }
          : current,
      );
      setActionError(null);
      setCombinedClipboardMessage("Metadata + EXIF pasted.");
    } catch {
      setActionError("粘贴全部信息失败");
      setCombinedClipboardMessage(null);
    }
  }

  async function togglePublish(item: PhotoItem) {
    const nextPublished = !Boolean(item.is_published);
    setPendingId(item.id);
    setActionError(null);

    try {
      const response = await fetch(`/api/photos/${item.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ isPublished: nextPublished }),
      });

      if (!response.ok) {
        throw new Error("更新发布状态失败");
      }

      setRows((current) =>
        current.map((row) => (row.id === item.id ? { ...row, is_published: nextPublished } : row)),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "更新发布状态失败";
      setActionError(message);
    } finally {
      setPendingId(null);
    }
  }

  async function saveEdit() {
    if (!editingId || !editForm) return;

    const tags = parseTagInput(editForm.tagsInput);
    const normalizedTakenAt = normalizeTakenAtToIso(editForm.takenAtLocal, editForm.takenAtOffset);

    setPendingId(editingId);
    setActionError(null);

    try {
      const currentHasExif = Boolean(
        editingItem?.make ||
          editingItem?.model ||
          editingItem?.lens ||
          editingItem?.focal_length ||
          editingItem?.aperture ||
          editingItem?.shutter_speed ||
          editingItem?.taken_at ||
          editingItem?.iso,
      );
      const formHasExifInput = Boolean(
        editForm.make.trim() ||
          editForm.model.trim() ||
          editForm.lens.trim() ||
          editForm.focalLength.trim() ||
          editForm.aperture.trim() ||
          editForm.shutterSpeed.trim() ||
          editForm.iso.trim() ||
          editForm.takenAtLocal.trim(),
      );

      const requestPayload: Record<string, unknown> = {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        location: editForm.location.trim(),
        collectionIds: editForm.collectionIds,
        tags,
      };

      if (currentHasExif || formHasExifInput) {
        requestPayload.exif = {
          make: editForm.make,
          model: editForm.model,
          lens: editForm.lens,
          focalLength: editForm.focalLength,
          aperture: editForm.aperture,
          shutterSpeed: editForm.shutterSpeed,
          iso: editForm.iso,
          takenAt: normalizedTakenAt,
        };
      }

      const response = await fetch(`/api/photos/${editingId}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify(requestPayload),
      });

      if (!response.ok) {
        throw new Error("保存照片信息失败");
      }

      const responsePayload = (await response.json()) as {
        id: string;
        title?: string;
        description?: string;
        location?: string;
        category_id?: string;
        tags?: PhotoTag[];
        collections?: CategoryItem[];
        make?: string | null;
        model?: string | null;
        lens?: string | null;
        focal_length?: string | null;
        aperture?: string | null;
        shutter_speed?: string | null;
        iso?: number | null;
        taken_at?: string | null;
      };

      setRows((current) =>
        current.map((row) =>
          row.id === editingId
            ? {
                ...row,
                title: responsePayload.title ?? editForm.title,
                description: responsePayload.description ?? editForm.description,
                location: responsePayload.location ?? editForm.location,
                category_id: responsePayload.category_id ?? editForm.collectionIds[0] ?? "",
                tags:
                  responsePayload.tags ??
                  tags.map((tagName) => ({
                    id: `${editingId}-${tagName}`,
                    name: tagName,
                    slug: tagName.toLowerCase().replace(/\s+/g, "-"),
                  })),
                collections:
                  responsePayload.collections ??
                  editForm.collectionIds
                    .map((id) => categories.find((category) => category.id === id))
                    .filter(Boolean) as CategoryItem[],
                make: responsePayload.make ?? editForm.make,
                model: responsePayload.model ?? editForm.model,
                lens: responsePayload.lens ?? editForm.lens,
                focal_length: responsePayload.focal_length ?? editForm.focalLength,
                aperture: responsePayload.aperture ?? editForm.aperture,
                shutter_speed: responsePayload.shutter_speed ?? editForm.shutterSpeed,
                iso:
                  responsePayload.iso ??
                  (editForm.iso.trim() ? Number.parseInt(editForm.iso.trim(), 10) || null : null),
                taken_at: responsePayload.taken_at ?? (normalizedTakenAt || null),
              }
            : row,
        ),
      );

      closeEdit();
    } catch (error) {
      const message = error instanceof Error ? error.message : "保存照片信息失败";
      setActionError(message);
    } finally {
      setPendingId(null);
    }
  }

  async function deletePermanently(item: PhotoItem) {
    if (!window.confirm(`Delete "${item.title}" permanently? This cannot be undone.`)) {
      return;
    }

    setPendingId(item.id);
    setActionError(null);

    try {
      const response = await fetch(`/api/photos/${item.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("删除照片失败");
      }

      setRows((current) => current.filter((row) => row.id !== item.id));
      if (editingId === item.id) {
        closeEdit();
      }
      setTotal((current) => Math.max(0, current - 1));
    } catch (error) {
      const message = error instanceof Error ? error.message : "删除照片失败";
      setActionError(message);
    } finally {
      setPendingId(null);
    }
  }

  function toggleSelected(photoId: string) {
    setSelectedIds((current) =>
      current.includes(photoId) ? current.filter((id) => id !== photoId) : [...current, photoId],
    );
  }

  function toggleSelectAllVisible() {
    setSelectedIds((current) => {
      const visibleIds = rows.map((item) => item.id);
      const allVisibleSelected = visibleIds.every((id) => current.includes(id));
      if (allVisibleSelected) {
        return current.filter((id) => !visibleIds.includes(id));
      }
      return Array.from(new Set([...current, ...visibleIds]));
    });
  }

  async function applyBulkCollection() {
    if (selectedIds.length === 0) {
      setActionError("请先选择照片");
      return;
    }
    if (!bulkCollectionId) {
      setActionError("请选择要归档的合集");
      return;
    }

    setLoading(true);
    setActionError(null);
    try {
      await Promise.all(
        selectedIds.map(async (photoId) => {
          const response = await fetch(`/api/photos/${photoId}`, {
            method: "PATCH",
            headers: {
              "content-type": "application/json",
            },
            body: JSON.stringify({ addCollectionId: bulkCollectionId }),
          });
          if (!response.ok) {
            throw new Error("批量归档失败");
          }
        }),
      );

      await loadPage(1, searchQuery, bulkCollectionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "批量归档失败";
      setActionError(message);
    } finally {
      setLoading(false);
    }
  }

  if (!rows.length && total === 0) {
    return (
      <div className="space-y-3">
        <Toolbar
          searchDraft={searchDraft}
          setSearchDraft={setSearchDraft}
          onSearch={async () => {
            setSearchQuery(searchDraft);
            await loadPage(1, searchDraft, bulkCollectionId || undefined);
          }}
          categories={categories}
          bulkCollectionId={bulkCollectionId}
          onBulkCollectionChange={async (value) => {
            setBulkCollectionId(value);
            await loadPage(1, searchQuery, value || undefined);
          }}
          onApplyBulk={() => void applyBulkCollection()}
          selectedCount={selectedIds.length}
          onClearSelection={() => setSelectedIds([])}
          loading={loading}
        />
        <p className="text-sm text-gray-600">No photos found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Toolbar
        searchDraft={searchDraft}
        setSearchDraft={setSearchDraft}
        onSearch={async () => {
          setSearchQuery(searchDraft);
          await loadPage(1, searchDraft, bulkCollectionId || undefined);
        }}
        categories={categories}
        bulkCollectionId={bulkCollectionId}
        onBulkCollectionChange={async (value) => {
          setBulkCollectionId(value);
          await loadPage(1, searchQuery, value || undefined);
        }}
        onApplyBulk={() => void applyBulkCollection()}
        selectedCount={selectedIds.length}
        onClearSelection={() => setSelectedIds([])}
        loading={loading}
      />

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full table-fixed divide-y divide-gray-200 text-left text-sm">
          <colgroup>
            <col className="w-10" />
            <col className="w-20" />
            <col className="w-[28%]" />
            <col className="w-[36%]" />
            <col className="w-44" />
          </colgroup>
          <thead>
            <tr>
              <th className="px-2 py-3 font-semibold text-gray-700">
                <input
                  type="checkbox"
                  aria-label="Select all photos"
                  checked={rows.length > 0 && rows.every((item) => selectedIds.includes(item.id))}
                  onChange={toggleSelectAllVisible}
                />
              </th>
              <th className="px-4 py-3 font-semibold text-gray-700">Preview</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Photo</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Details</th>
              <th className="px-4 py-3 font-semibold text-gray-700">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((item) => (
              <tr key={item.id}>
                <td className="px-2 py-3 align-middle">
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.title}`}
                    checked={selectedIds.includes(item.id)}
                    onChange={() => toggleSelected(item.id)}
                  />
                </td>
                <td className="px-4 py-3 align-middle">
                  <div className="relative h-14 w-14 overflow-hidden rounded border border-gray-200 bg-gray-100">
                    {item.thumbnail_url ? (
                      <Image
                        src={item.thumbnail_url}
                        alt={item.title}
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3 align-middle">
                  <p className="truncate font-medium text-gray-900">{item.title}</p>
                  <p className="mt-1 truncate text-xs text-gray-500">{item.description || "—"}</p>
                </td>

                <td className="px-4 py-3 align-middle">
                  <div className="space-y-2">
                    <div>
                      <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-gray-500">Location</p>
                      <div className="flex flex-wrap gap-1">
                        <span className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] text-gray-700">
                          {item.location || "—"}
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-gray-500">Collections</p>
                      <div className="flex flex-wrap gap-1">
                        {(item.collections ?? []).length > 0 ? (
                          <>
                            {(item.collections ?? []).slice(0, 3).map((collection) => (
                              <span
                                key={collection.id}
                                className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] text-gray-700"
                              >
                                {collection.name}
                              </span>
                            ))}
                            {(item.collections ?? []).length > 3 ? (
                              <span className="rounded border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] text-gray-600">
                                +{(item.collections ?? []).length - 3}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[10px] text-gray-400">—</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-gray-500">Tags</p>
                      <div className="flex flex-wrap gap-1">
                        {(item.tags ?? []).length > 0 ? (
                          <>
                            {(item.tags ?? []).slice(0, 4).map((tag) => (
                              <span
                                key={tag.id}
                                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-700"
                              >
                                #{tag.name}
                              </span>
                            ))}
                            {(item.tags ?? []).length > 4 ? (
                              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600">
                                +{(item.tags ?? []).length - 4}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[10px] text-gray-400">—</span>
                        )}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 align-middle">
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 disabled:opacity-50"
                      disabled={pendingId === item.id}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePublish(item)}
                      className={`rounded border px-2 py-1 text-xs font-medium disabled:opacity-50 ${
                        item.is_published
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-amber-300 bg-amber-50 text-amber-700"
                      }`}
                      disabled={pendingId === item.id}
                    >
                      {item.is_published ? "Unpublish" : "Publish"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePermanently(item)}
                      className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-700 disabled:opacity-50"
                      disabled={pendingId === item.id}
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

      <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600">
        <span>
          Page {page} / {pageCount} • Total {total} • Page Size {pageSize}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPage(Math.max(1, page - 1), searchQuery, bulkCollectionId || undefined)}
            disabled={page <= 1 || loading}
            className="rounded border border-gray-300 px-2 py-1 disabled:opacity-50"
          >
            Prev
          </button>
          <button
            type="button"
            onClick={() => void loadPage(Math.min(pageCount, page + 1), searchQuery, bulkCollectionId || undefined)}
            disabled={page >= pageCount || loading}
            className="rounded border border-gray-300 px-2 py-1 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {editingItem && editForm ? (
          <motion.div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
          >
          <button
            type="button"
            aria-label="Close modal"
            onClick={closeEdit}
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
          />
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="relative z-10 flex h-[86vh] w-[min(1220px,92vw)] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Edit Photo</h2>
                <p className="text-xs text-gray-500">{editingItem.id}</p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {combinedClipboardMessage ? (
                  <span className="text-[11px] text-gray-500">{combinedClipboardMessage}</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void copyAll()}
                  className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] font-medium text-gray-700"
                >
                  Copy All
                </button>
                <button
                  type="button"
                  onClick={() => void pasteAll()}
                  className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] font-medium text-gray-700"
                >
                  Paste All
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 grid grid-cols-1 gap-3 md:grid-cols-2">
              <section className="space-y-2 rounded-lg border border-gray-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">Photo Metadata</p>
                  <div className="flex items-center gap-2">
                    {metadataClipboardMessage ? (
                      <span className="text-[11px] text-gray-500">{metadataClipboardMessage}</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void copyMetadata()}
                      className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] font-medium text-gray-700"
                    >
                      Copy Metadata
                    </button>
                    <button
                      type="button"
                      onClick={() => void pasteMetadata()}
                      className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] font-medium text-gray-700"
                    >
                      Paste Metadata
                    </button>
                  </div>
                </div>
                <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                  Title
                  <input
                    value={editForm.title}
                    onChange={(event) =>
                      setEditForm((current) => (current ? { ...current, title: event.target.value } : current))
                    }
                    className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                  Location
                  <input
                    value={editForm.location}
                    onChange={(event) =>
                      setEditForm((current) => (current ? { ...current, location: event.target.value } : current))
                    }
                    className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                  Description
                  <textarea
                    value={editForm.description}
                    onChange={(event) =>
                    setEditForm((current) =>
                      current ? { ...current, description: event.target.value } : current,
                    )
                  }
                    rows={3}
                    className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                  />
                </label>
                <div>
                  <p className="mb-1 text-xs font-medium text-gray-700">Collections</p>
                  <div className="rounded border border-gray-300 bg-white p-2">
                    <div className="grid max-h-52 grid-cols-1 gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
                      {categories.map((category) => {
                        const checked = editForm.collectionIds.includes(category.id);
                        return (
                          <label
                            key={category.id}
                            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-gray-800 hover:bg-gray-50"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setEditForm((current) => {
                                  if (!current) return current;
                                  return {
                                    ...current,
                                    collectionIds: checked
                                      ? current.collectionIds.filter((id) => id !== category.id)
                                      : [...current.collectionIds, category.id],
                                  };
                                })
                              }
                            />
                            <span className="truncate">{category.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                  Tags (comma separated)
                  <input
                    value={editForm.tagsInput}
                    onChange={(event) =>
                      setEditForm((current) => (current ? { ...current, tagsInput: event.target.value } : current))
                    }
                    className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                  />
                </label>
              </section>

              <section className="space-y-2 rounded-lg border border-gray-200 bg-gray-50/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">EXIF (Optional)</p>
                  <div className="flex items-center gap-2">
                    {exifClipboardMessage ? <span className="text-[11px] text-gray-500">{exifClipboardMessage}</span> : null}
                    <button
                      type="button"
                      onClick={() => void copyExif()}
                      className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] font-medium text-gray-700"
                    >
                      Copy EXIF
                    </button>
                    <button
                      type="button"
                      onClick={() => void pasteExif()}
                      className="rounded border border-gray-300 bg-white px-2 py-1 text-[11px] font-medium text-gray-700"
                    >
                      Paste EXIF
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                    Camera Make
                    <input
                      value={editForm.make}
                      onChange={(event) =>
                        setEditForm((current) => (current ? { ...current, make: event.target.value } : current))
                      }
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                    Camera Model
                    <input
                      value={editForm.model}
                      onChange={(event) =>
                        setEditForm((current) => (current ? { ...current, model: event.target.value } : current))
                      }
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700 xl:col-span-2">
                    Lens
                    <input
                      value={editForm.lens}
                      onChange={(event) =>
                        setEditForm((current) => (current ? { ...current, lens: event.target.value } : current))
                      }
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                    Focal Length
                    <input
                      value={editForm.focalLength}
                      onChange={(event) =>
                        setEditForm((current) =>
                          current ? { ...current, focalLength: event.target.value } : current,
                        )
                      }
                      placeholder="e.g. 50mm"
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                    Aperture
                    <input
                      value={editForm.aperture}
                      onChange={(event) =>
                        setEditForm((current) =>
                          current ? { ...current, aperture: event.target.value } : current,
                        )
                      }
                      placeholder="e.g. f/2.8"
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                    Shutter Speed
                    <input
                      value={editForm.shutterSpeed}
                      onChange={(event) =>
                        setEditForm((current) =>
                          current ? { ...current, shutterSpeed: event.target.value } : current,
                        )
                      }
                      placeholder="e.g. 1/4000s"
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                    ISO
                    <input
                      value={editForm.iso}
                      onChange={(event) =>
                        setEditForm((current) => (current ? { ...current, iso: event.target.value } : current))
                      }
                      inputMode="numeric"
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700 xl:col-span-2">
                    Date Taken (Local)
                    <input
                      type="datetime-local"
                      step={1}
                      value={editForm.takenAtLocal}
                      onChange={(event) =>
                        setEditForm((current) => (current ? { ...current, takenAtLocal: event.target.value } : current))
                      }
                      placeholder="YYYY-MM-DDTHH:mm:ss"
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-gray-700">
                    Capture Timezone
                    <select
                      value={editForm.takenAtOffset}
                      onChange={(event) =>
                        setEditForm((current) => (current ? { ...current, takenAtOffset: event.target.value } : current))
                      }
                      className="rounded border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
                    >
                      {TIMEZONE_OFFSET_OPTIONS.map((offset) => (
                        <option key={offset} value={offset}>
                          UTC{offset}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void saveEdit()}
                disabled={pendingId === editingId}
                className="rounded bg-gray-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={closeEdit}
                className="rounded border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700"
              >
                Cancel
              </button>
            </div>
          </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {actionError ? <p className="text-sm text-red-700">{actionError}</p> : null}
    </div>
  );
}

function Toolbar({
  searchDraft,
  setSearchDraft,
  onSearch,
  categories,
  bulkCollectionId,
  onBulkCollectionChange,
  onApplyBulk,
  selectedCount,
  onClearSelection,
  loading,
}: {
  searchDraft: string;
  setSearchDraft: (value: string) => void;
  onSearch: () => Promise<void>;
  categories: CategoryItem[];
  bulkCollectionId: string;
  onBulkCollectionChange: (value: string) => Promise<void>;
  onApplyBulk: () => void;
  selectedCount: number;
  onClearSelection: () => void;
  loading: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-3 md:flex-row md:items-center">
      <div className="flex flex-1 items-center gap-2">
        <input
          value={searchDraft}
          onChange={(event) => setSearchDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void onSearch();
            }
          }}
          placeholder="Search title, description, EXIF, location, tags..."
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm text-gray-900"
        />
        <button
          type="button"
          onClick={() => void onSearch()}
          disabled={loading}
          className="rounded border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 disabled:opacity-50"
        >
          Search
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-gray-600">
          Selected: <span className="font-semibold text-gray-900">{selectedCount}</span>
        </span>
        <button
          type="button"
          onClick={onClearSelection}
          disabled={selectedCount === 0}
          className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700 disabled:opacity-50"
        >
          Clear
        </button>
        <select
          value={bulkCollectionId}
          onChange={(event) => void onBulkCollectionChange(event.target.value)}
          className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-900"
        >
          <option value="">Select collection...</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onApplyBulk}
          disabled={loading}
          className="rounded bg-gray-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          Apply To Selected
        </button>
      </div>
    </div>
  );
}
