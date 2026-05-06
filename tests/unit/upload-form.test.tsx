import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emitSiteEvent } from "@/lib/client/site-events";
import { UploadForm } from "../../components/admin/UploadForm";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/upload",
}));

vi.mock("@/lib/client/site-events", () => ({
  emitSiteEvent: vi.fn(),
}));

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe("UploadForm", () => {
  let aiSuggestionPayload: {
    ok: boolean;
    suggestions: {
      titleSuggestion: string | null;
      locationSuggestion: string | null;
      tagSuggestions: string[];
      descriptionSuggestion: string | null;
      personCandidates: Array<{ id: string; displayName: string; confidence: "low" | "medium" | "high" }>;
      confidence: "low" | "medium" | "high";
      reasoningSummary: string | null;
    };
    error?: string;
  };

  beforeEach(() => {
    aiSuggestionPayload = {
      ok: true,
      suggestions: {
        titleSuggestion: "Rainy Crossing",
        locationSuggestion: "黄金海岸冲浪者天堂，澳洲",
        tagSuggestions: ["street", "rain"],
        descriptionSuggestion: "A quiet crossing in the rain.",
        personCandidates: [{ id: "p1", displayName: "Akari Sato", confidence: "medium" }],
        confidence: "medium",
        reasoningSummary: "hidden",
      },
    };
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.includes("/api/categories")) {
          return {
            ok: true,
            json: async () => ({
              items: [{ id: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203", name: "Landscape" }],
            }),
          };
        }

        if (url.includes("/api/ai/metadata-suggestions")) {
          return {
            ok: true,
            json: async () => aiSuggestionPayload,
          };
        }

        throw new Error(`Unhandled fetch: ${url}`);
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    cleanup();
  });

  it("submits file and metadata", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "p1" });

    render(<UploadForm onSubmit={onSubmit} />);

    expect(screen.queryByText(/select at least one collection/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Sunset" },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Landscape" }));

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    const file = new File(["abc"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const submitButton = screen.getByRole("button", { name: /commit to archive/i });
    fireEvent.submit(submitButton.closest("form") as HTMLFormElement);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Sunset",
        categoryId: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203",
        collectionIds: ["3f4f93fb-10ce-4e2d-a39f-46f711f1a203"],
        isPublished: true,
      }),
    );
  });

  it("passes isPublished=false when publish immediately is unchecked", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "p1" });

    render(<UploadForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Sunset" },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Landscape" }));
    fireEvent.click(screen.getByLabelText(/publish immediately/i));

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    const file = new File(["abc"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const submitButton = screen.getByRole("button", { name: /commit to archive/i });
    fireEvent.submit(submitButton.closest("form") as HTMLFormElement);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        isPublished: false,
      }),
    );
  });

  it("parses tags with english comma, chinese comma and spaces", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "p1" });

    render(<UploadForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Sunset" },
    });
    fireEvent.change(screen.getByLabelText(/tags/i), {
      target: { value: "street， night,cinematic portrait  moody" },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Landscape" }));

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    const file = new File(["abc"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const submitButton = screen.getByRole("button", { name: /commit to archive/i });
    fireEvent.submit(submitButton.closest("form") as HTMLFormElement);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        tags: ["street", "night", "cinematic", "portrait", "moody"],
      }),
    );
  });

  it("applies AI suggestions back into the form before upload", async () => {
    render(<UploadForm onSubmit={vi.fn().mockResolvedValue({ id: "p1" })} />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["abc"], "photo.jpg", { type: "image/jpeg" })] },
    });

    fireEvent.click(screen.getByRole("button", { name: /generate suggestions/i }));

    await screen.findByText("Rainy Crossing");
    expect(screen.queryByText(/ai review/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("ai-review-status")).toBeInTheDocument();
    expect(within(screen.getByTestId("ai-review-status")).getByText(/suggestions ready/i)).toBeInTheDocument();
    expect(within(screen.getByTestId("upload-prep-left")).queryByText(/suggestions ready/i)).not.toBeInTheDocument();
    expect(screen.getByText(/title suggestion/i)).toBeInTheDocument();
    expect(screen.getByText(/address suggestion/i)).toBeInTheDocument();
    expect(screen.getByText(/tags suggestion/i)).toBeInTheDocument();
    expect(screen.getByText(/description suggestion/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /apply all/i }));

    expect(screen.getByLabelText(/title/i)).toHaveValue("Rainy Crossing");
    expect(screen.getByLabelText(/location/i)).toHaveValue("黄金海岸冲浪者天堂，澳洲");
    expect(screen.getByLabelText(/tags/i)).toHaveValue("street, rain");
    expect(screen.getByLabelText(/description \/ story/i)).toHaveValue("A quiet crossing in the rain.");
    expect(screen.getByText("Akari Sato")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /applied/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText("hidden")).not.toBeInTheDocument();
  });

  it("keeps applied state until manual edits restore the actions", async () => {
    render(<UploadForm onSubmit={vi.fn().mockResolvedValue({ id: "p1" })} />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["abc"], "photo.jpg", { type: "image/jpeg" })] },
    });

    fireEvent.click(screen.getByRole("button", { name: /generate suggestions/i }));
    await screen.findByText("Rainy Crossing");

    vi.useFakeTimers();

    fireEvent.click(within(screen.getByTestId("field-panel-title")).getByRole("button", { name: /apply title/i }));
    expect(within(screen.getByTestId("field-panel-title")).getByRole("button", { name: /applied/i })).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_200);
    });
    expect(within(screen.getByTestId("field-panel-title")).getByRole("button", { name: /applied/i })).toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId("ai-review-status")).getByRole("button", { name: /apply all/i }));
    expect(within(screen.getByTestId("ai-review-status")).getByRole("button", { name: /applied/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Manual override" },
    });

    expect(within(screen.getByTestId("field-panel-title")).getByRole("button", { name: /apply title/i })).toBeInTheDocument();
    expect(within(screen.getByTestId("ai-review-status")).getByRole("button", { name: /apply all/i })).toBeInTheDocument();
  });

  it("renders analysis progress below the divider while suggestions are loading", async () => {
    const deferredResponse = createDeferred<{
      ok: true;
      json: () => Promise<typeof aiSuggestionPayload>;
    }>();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url.includes("/api/categories")) {
          return {
            ok: true,
            json: async () => ({
              items: [{ id: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203", name: "Landscape" }],
            }),
          };
        }

        if (url.includes("/api/ai/metadata-suggestions")) {
          return deferredResponse.promise;
        }

        throw new Error(`Unhandled fetch: ${url}`);
      }),
    );

    render(<UploadForm onSubmit={vi.fn().mockResolvedValue({ id: "p1" })} />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["abc"], "photo.jpg", { type: "image/jpeg" })] },
    });

    fireEvent.click(screen.getByRole("button", { name: /generate suggestions/i }));

    const statusBar = await screen.findByTestId("ai-review-status");
    expect(within(statusBar).getByText(/analyzing frame/i)).toBeInTheDocument();
    expect(within(statusBar).getByText(/10%/i)).toBeInTheDocument();
    expect(within(screen.getByTestId("upload-prep-left")).queryByText(/analyzing frame/i)).not.toBeInTheDocument();

    deferredResponse.resolve({
      ok: true,
      json: async () => aiSuggestionPayload,
    });

    await screen.findByText("Rainy Crossing");
  });

  it("emits AI upload completion after an AI-assisted upload", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "p1" });

    render(<UploadForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Original title" },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Landscape" }));

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["abc"], "photo.jpg", { type: "image/jpeg" })] },
    });

    fireEvent.click(screen.getByRole("button", { name: /generate suggestions/i }));
    await screen.findByText("Rainy Crossing");
    fireEvent.click(screen.getByRole("button", { name: /apply all/i }));
    fireEvent.submit(screen.getByRole("button", { name: /commit to archive/i }).closest("form") as HTMLFormElement);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(emitSiteEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "ai_metadata_upload_completed",
        path: "/admin/upload",
        metadata: expect.objectContaining({
          assistantStatus: "succeeded",
          appliedFieldCount: 4,
          selectedCollectionCount: 1,
          appliedFields: expect.arrayContaining(["title", "location", "tags", "description"]),
        }),
      }),
    );
  });

  it("keeps manual upload available after AI suggestion failure", async () => {
    aiSuggestionPayload = {
      ok: false,
      suggestions: {
        titleSuggestion: null,
        locationSuggestion: null,
        tagSuggestions: [],
        descriptionSuggestion: null,
        personCandidates: [],
        confidence: "low",
        reasoningSummary: null,
      },
      error: "AI_SUGGESTION_MODEL_FAILED",
    };
    const onSubmit = vi.fn().mockResolvedValue({ id: "p1" });

    render(<UploadForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Manual title" },
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Landscape" }));

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["abc"], "photo.jpg", { type: "image/jpeg" })] },
    });

    fireEvent.click(screen.getByRole("button", { name: /generate suggestions/i }));
    expect(await screen.findByText(/manual upload/i)).toBeInTheDocument();

    fireEvent.submit(screen.getByRole("button", { name: /commit to archive/i }).closest("form") as HTMLFormElement);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(emitSiteEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "ai_metadata_upload_completed",
        path: "/admin/upload",
        metadata: expect.objectContaining({
          assistantStatus: "failed",
          appliedFieldCount: 0,
          selectedCollectionCount: 1,
        }),
      }),
    );
  });

  it("only shows the collections warning when submit is attempted without a selection", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ id: "p1" });

    render(<UploadForm onSubmit={onSubmit} />);

    expect(screen.queryByText(/select at least one collection/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: "Need collection" },
    });

    const fileInput = screen.getByLabelText(/select image/i) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["abc"], "photo.jpg", { type: "image/jpeg" })] },
    });

    fireEvent.submit(screen.getByRole("button", { name: /commit to archive/i }).closest("form") as HTMLFormElement);

    expect(await screen.findByText(/select at least one collection/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("renders a two-tier layout with a separated preparation zone and edit zone", async () => {
    render(<UploadForm onSubmit={vi.fn().mockResolvedValue({ id: "p1" })} />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Landscape" })).toBeInTheDocument());

    const prepLeft = screen.getByTestId("upload-prep-left");
    const prepRight = screen.getByTestId("upload-prep-right");
    const editLeft = screen.getByTestId("upload-edit-left");
    const editRight = screen.getByTestId("upload-edit-right");

    expect(within(prepLeft).getByText("Collections")).toBeInTheDocument();
    expect(within(prepLeft).getByText("AI Analyze")).toBeInTheDocument();
    expect(within(prepRight).getByText("Image")).toBeInTheDocument();
    expect(within(prepLeft).getByTestId("collections-shell")).toBeInTheDocument();
    expect(within(prepLeft).getByTestId("collections-scroll-region")).toBeInTheDocument();
    expect(screen.getByTestId("upload-layout-separator")).toBeInTheDocument();

    expect(within(editLeft).getByLabelText(/tags/i)).toBeInTheDocument();
    expect(within(editLeft).getByLabelText(/description \/ story/i)).toBeInTheDocument();
    expect(within(editRight).getByLabelText(/title/i)).toBeInTheDocument();
    expect(within(editRight).getByLabelText(/location/i)).toBeInTheDocument();
  });
});
