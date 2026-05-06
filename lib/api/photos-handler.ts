import { fail, ok } from "./response";

type ListPhotosInput = {
  page: number;
  pageSize: number;
  categorySlug?: string;
  search?: string;
  publicOnly: boolean;
  tags?: string[];
  focalMin?: number;
  focalMax?: number;
  apertureMin?: number;
  apertureMax?: number;
  sort?: "newest" | "oldest" | "title_asc" | "title_desc";
};

type Session = { user: { id: string } } | null;

export async function listPhotos(
  input: ListPhotosInput,
  deps: {
    queryPhotos: (input: ListPhotosInput) => Promise<unknown[]>;
  },
) {
  const items = await deps.queryPhotos(input);
  return ok({ items, page: input.page, pageSize: input.pageSize });
}

export async function getPhotoById(
  id: string,
  deps: {
    queryPhotoById: (id: string) => Promise<unknown | null>;
  },
) {
  const item = await deps.queryPhotoById(id);
  if (!item) {
    return fail(404, "PHOTO_NOT_FOUND");
  }

  return ok(item);
}

export async function updatePhoto(
  id: string,
  patch: {
    title?: string;
    description?: string;
    categoryId?: string;
    location?: string;
    isPublished?: boolean;
    tags?: string[];
    collectionIds?: string[];
    addCollectionId?: string;
    make?: string | null;
    model?: string | null;
    lens?: string | null;
    focalLength?: string | null;
    aperture?: string | null;
    shutterSpeed?: string | null;
    iso?: number | null;
    takenAt?: string | null;
  },
  deps: {
    requireAuth: () => Promise<Session>;
    patchPhoto: (
      id: string,
      patch: {
        title?: string;
        description?: string;
        categoryId?: string;
        location?: string;
        isPublished?: boolean;
        tags?: string[];
        collectionIds?: string[];
        addCollectionId?: string;
        make?: string | null;
        model?: string | null;
        lens?: string | null;
        focalLength?: string | null;
        aperture?: string | null;
        shutterSpeed?: string | null;
        iso?: number | null;
        takenAt?: string | null;
      },
    ) => Promise<unknown | null>;
  },
) {
  const session = await deps.requireAuth();
  if (!session) {
    return fail(401, "UNAUTHORIZED");
  }

  const updated = await deps.patchPhoto(id, patch);
  if (!updated) {
    return fail(404, "PHOTO_NOT_FOUND");
  }

  return ok(updated);
}

export async function deletePhoto(
  id: string,
  deps: {
    requireAuth: () => Promise<Session>;
    removePhoto: (id: string) => Promise<boolean>;
  },
) {
  const session = await deps.requireAuth();
  if (!session) {
    return fail(401, "UNAUTHORIZED");
  }

  const deleted = await deps.removePhoto(id);
  if (!deleted) {
    return fail(404, "PHOTO_NOT_FOUND");
  }

  return ok({ id, deleted: true });
}
