import { categoryInputSchema } from "../validators/category";
import { fail, ok } from "./response";

type Session = { user: { id: string } } | null;

export async function listCategories(deps: {
  queryCategories: () => Promise<unknown[]>;
}) {
  const items = await deps.queryCategories();
  return ok({ items });
}

export async function createCategory(
  input: {
    name: string;
    slug: string;
    sortOrder?: number;
  },
  deps: {
    requireAuth: () => Promise<Session>;
    insertCategory: (input: {
      name: string;
      slug: string;
      sortOrder: number;
    }) => Promise<unknown | null>;
  },
) {
  const session = await deps.requireAuth();
  if (!session) {
    return fail(401, "UNAUTHORIZED");
  }

  const parsed = categoryInputSchema.safeParse({
    name: input.name,
    slug: input.slug,
    sortOrder: input.sortOrder,
  });

  if (!parsed.success) {
    return fail(400, "INVALID_PAYLOAD");
  }

  const created = await deps.insertCategory(parsed.data);
  return ok(created, 201);
}

export async function updateCategory(
  id: string,
  input: {
    name: string;
    slug: string;
    sortOrder?: number;
  },
  deps: {
    requireAuth: () => Promise<Session>;
    patchCategory: (id: string, input: {
      name: string;
      slug: string;
      sortOrder?: number;
    }) => Promise<unknown | null>;
  },
) {
  const session = await deps.requireAuth();
  if (!session) {
    return fail(401, "UNAUTHORIZED");
  }

  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail(400, "INVALID_PAYLOAD");
  }

  const updated = await deps.patchCategory(id, parsed.data);
  if (!updated) {
    return fail(404, "CATEGORY_NOT_FOUND");
  }

  return ok(updated);
}

export async function deleteCategory(
  id: string,
  deps: {
    requireAuth: () => Promise<Session>;
    removeCategory: (id: string) => Promise<boolean>;
  },
) {
  const session = await deps.requireAuth();
  if (!session) {
    return fail(401, "UNAUTHORIZED");
  }

  const deleted = await deps.removeCategory(id);
  if (!deleted) {
    return fail(404, "CATEGORY_NOT_FOUND");
  }

  return ok({ id, deleted: true });
}
