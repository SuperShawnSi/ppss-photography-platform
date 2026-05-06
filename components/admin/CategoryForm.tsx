"use client";

import { FormEvent, useState } from "react";

type CategoryPayload = {
  name: string;
};

type CategoryFormProps = {
  onSubmit?: (payload: CategoryPayload) => Promise<unknown>;
  onSaved?: () => void;
};

export function CategoryForm({ onSubmit, onSaved }: CategoryFormProps) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submitCategory(payload: CategoryPayload) {
    if (onSubmit) {
      return onSubmit(payload);
    }

    const response = await fetch("/api/categories", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(await extractCategoryErrorMessage(response));
    }

    return response.json();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    setError(null);

    try {
      await submitCategory({ name: name.trim() });
      setName("");
      setStatus("Collection created");
      onSaved?.();
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "CATEGORY_CREATE_FAILED";
      setError(message);
    }
  }

  return (
    <form className="space-y-4 rounded-xl border border-gray-200 bg-white p-4" onSubmit={handleSubmit}>
      <div>
        <label htmlFor="category-name" className="mb-1 block text-sm font-medium text-gray-700">
          Collection Name
        </label>
        <input
          id="category-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
          placeholder="e.g. Gold Coast Trip"
          required
        />
        <p className="mt-1 text-xs text-gray-500">
          Slug and order are auto-generated. You only need to name this collection.
        </p>
      </div>

      <button type="submit" className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white">
        Create Collection
      </button>

      {status ? <p className="text-sm text-green-700">{status}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </form>
  );
}

async function extractCategoryErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: unknown };
    if (typeof payload.error === "string" && payload.error) {
      return payload.error;
    }
  } catch {
    // ignore parse errors
  }

  if (response.status === 400) {
    return "INVALID_PAYLOAD";
  }

  if (response.status === 401) {
    return "UNAUTHORIZED";
  }

  return "CATEGORY_CREATE_FAILED";
}
