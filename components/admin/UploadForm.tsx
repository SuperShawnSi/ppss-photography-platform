"use client";

import { FormEvent, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type ReactNode, type SetStateAction } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useUploadPhoto } from "../../hooks/useUploadPhoto";
import {
  AiMetadataAssistant,
  type AiMetadataAssistantStatus,
  type AiMetadataOutputLanguage,
  type AiMetadataPromptMode,
} from "@/components/admin/AiMetadataAssistant";
import {
  EMPTY_AI_METADATA_SUGGESTIONS,
  type AiMetadataSuggestionRequest,
  type AiMetadataSuggestionResponse,
  type AiMetadataSuggestions,
} from "@/lib/ai/metadata-suggestion-contract";
import { emitSiteEvent } from "@/lib/client/site-events";
import { extractExif, prepareAiSuggestionImage } from "@/lib/image";
import { parseTagInput } from "@/lib/tags/parse-tag-input";

type UploadFormProps = {
  onSubmit?: (input: {
    title: string;
    categoryId: string;
    collectionIds?: string[];
    location?: string;
    description?: string;
    tags?: string[];
    isPublished?: boolean;
    file: File;
  }) => Promise<{ id: string }>;
};

type AiAppliedField = "title" | "location" | "tags" | "description";
type ApplySource = "single" | "all";
type BrowserTimeout = number;

const AI_PROGRESS_SCHEDULE = [
  { delay: 0, value: 10 },
  { delay: 900, value: 22 },
  { delay: 1_900, value: 36 },
  { delay: 3_200, value: 52 },
  { delay: 5_000, value: 68 },
  { delay: 7_600, value: 82 },
  { delay: 9_800, value: 90 },
] as const;

const UPLOAD_LAYOUT_GRID_COLUMNS = "xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.92fr)]";

export function UploadForm({ onSubmit }: UploadFormProps) {
  const { upload, isUploading, error, progress, reset } = useUploadPhoto();
  const submitUpload = onSubmit ?? upload;
  const pathname = usePathname();

  const [title, setTitle] = useState("");
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPublished, setIsPublished] = useState(true);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [collectionsInvalid, setCollectionsInvalid] = useState(false);

  const [aiStatus, setAiStatus] = useState<AiMetadataAssistantStatus>("idle");
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<AiMetadataSuggestions>(EMPTY_AI_METADATA_SUGGESTIONS);
  const [aiPromptMode, setAiPromptMode] = useState<AiMetadataPromptMode>("auto");
  const [aiUserPrompt, setAiUserPrompt] = useState("");
  const [aiOutputLanguage, setAiOutputLanguage] = useState<AiMetadataOutputLanguage>("zh-CN");
  const [aiProgressPercent, setAiProgressPercent] = useState<number | null>(null);
  const [aiAppliedFields, setAiAppliedFields] = useState<Record<AiAppliedField, boolean>>({
    title: false,
    location: false,
    tags: false,
    description: false,
  });
  const [aiFlashFields, setAiFlashFields] = useState<Record<AiAppliedField, boolean>>({
    title: false,
    location: false,
    tags: false,
    description: false,
  });
  const [aiApplyAllApplied, setAiApplyAllApplied] = useState(false);
  const [aiApplyAllFlash, setAiApplyAllFlash] = useState(false);

  const aiSessionRef = useRef<{
    interacted: boolean;
    lastSuggestionStatus: "idle" | "requested" | "succeeded" | "failed";
    appliedFields: Set<AiAppliedField>;
  }>({
    interacted: false,
    lastSuggestionStatus: "idle",
    appliedFields: new Set(),
  });
  const aiProgressTimeoutsRef = useRef<BrowserTimeout[]>([]);
  const fieldFlashTimeoutsRef = useRef<Record<AiAppliedField, BrowserTimeout | null>>({
    title: null,
    location: null,
    tags: null,
    description: null,
  });
  const applyAllFlashTimeoutRef = useRef<BrowserTimeout | null>(null);

  const trackingPath = pathname && pathname.startsWith("/") ? pathname : "/admin/upload";
  const aiHasRenderableSuggestions =
    Boolean(aiSuggestions.titleSuggestion) ||
    Boolean(aiSuggestions.locationSuggestion) ||
    aiSuggestions.tagSuggestions.length > 0 ||
    Boolean(aiSuggestions.descriptionSuggestion);

  useEffect(() => {
    let alive = true;

    async function loadCategories() {
      try {
        const response = await fetch("/api/categories");
        const payload = await response.json();
        const items = Array.isArray(payload.items) ? payload.items : [];
        if (alive) {
          setCategories(items);
        }
      } catch {
        if (alive) setCategoriesError("Failed to load categories");
      } finally {
        if (alive) setIsLoadingCategories(false);
      }
    }

    loadCategories();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    setPreviewUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [file]);

  useEffect(
    () => () => {
      clearAiProgress(aiProgressTimeoutsRef);
      clearAllFieldFlash(fieldFlashTimeoutsRef, setAiFlashFields);
      clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    },
    [],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    if (collectionIds.length === 0) {
      setCollectionsInvalid(true);
      return;
    }

    const tags = parseTagInput(tagsInput);

    try {
      const result = await submitUpload({
        title,
        categoryId: collectionIds[0],
        collectionIds,
        location: location || undefined,
        description,
        tags,
        isPublished,
        file,
      });

      if (aiSessionRef.current.interacted) {
        emitSiteEvent({
          eventType: "ai_metadata_upload_completed",
          path: trackingPath,
          metadata: {
            assistantStatus: aiSessionRef.current.lastSuggestionStatus,
            appliedFieldCount: aiSessionRef.current.appliedFields.size,
            appliedFields: Array.from(aiSessionRef.current.appliedFields),
            selectedCollectionCount: collectionIds.length,
          },
        });
      }

      resetAiState();
      setSuccess(result.id);
      setFile(null);
    } catch {
      // Error is handled by the hook.
    }
  }

  function handleClearForm() {
    setTitle("");
    setDescription("");
    setLocation("");
    setTagsInput("");
    setFile(null);
    setPreviewUrl(null);
    setSuccess(null);
    setIsPublished(true);
    setCollectionIds([]);
    setCollectionsInvalid(false);
    setAiPromptMode("auto");
    setAiUserPrompt("");
    setAiOutputLanguage("zh-CN");
    resetAiState();
    reset();
  }

  function resetAiState() {
    clearAiProgress(aiProgressTimeoutsRef);
    clearAllFieldFlash(fieldFlashTimeoutsRef, setAiFlashFields);
    clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    setAiStatus("idle");
    setAiError(null);
    setAiProgressPercent(null);
    setAiSuggestions(EMPTY_AI_METADATA_SUGGESTIONS);
    setAiAppliedFields({
      title: false,
      location: false,
      tags: false,
      description: false,
    });
    setAiFlashFields({
      title: false,
      location: false,
      tags: false,
      description: false,
    });
    setAiApplyAllApplied(false);
    aiSessionRef.current.interacted = false;
    aiSessionRef.current.lastSuggestionStatus = "idle";
    aiSessionRef.current.appliedFields.clear();
  }

  function triggerFieldFlash(field: AiAppliedField) {
    clearFieldFlash(field, fieldFlashTimeoutsRef, setAiFlashFields);
    setAiFlashFields((current) => ({ ...current, [field]: true }));
    fieldFlashTimeoutsRef.current[field] = window.setTimeout(() => {
      setAiFlashFields((current) => ({ ...current, [field]: false }));
      fieldFlashTimeoutsRef.current[field] = null;
    }, 1_000);
  }

  function triggerApplyAllFlash() {
    clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    setAiApplyAllFlash(true);
    applyAllFlashTimeoutRef.current = window.setTimeout(() => {
      setAiApplyAllFlash(false);
      applyAllFlashTimeoutRef.current = null;
    }, 1_000);
  }

  function startAiProgress() {
    clearAiProgress(aiProgressTimeoutsRef);
    setAiProgressPercent(AI_PROGRESS_SCHEDULE[0].value);

    AI_PROGRESS_SCHEDULE.slice(1).forEach((step) => {
      const timeoutId = window.setTimeout(() => {
        setAiProgressPercent((current) => (current == null || current < step.value ? step.value : current));
      }, step.delay);

      aiProgressTimeoutsRef.current.push(timeoutId);
    });
  }

  function finishAiProgress() {
    clearAiProgress(aiProgressTimeoutsRef);
    setAiProgressPercent(null);
  }

  function trackAiEvent(
    eventType:
      | "ai_metadata_suggestion_requested"
      | "ai_metadata_suggestion_succeeded"
      | "ai_metadata_suggestion_failed"
      | "ai_metadata_field_applied",
    metadata: Record<string, unknown>,
  ) {
    emitSiteEvent({
      eventType,
      path: trackingPath,
      metadata,
    });
  }

  async function handleGenerateSuggestions() {
    if (!file || aiStatus === "loading") return;

    setAiStatus("loading");
    setAiError(null);
    setAiSuggestions(EMPTY_AI_METADATA_SUGGESTIONS);
    setAiAppliedFields({
      title: false,
      location: false,
      tags: false,
      description: false,
    });
    setAiFlashFields({
      title: false,
      location: false,
      tags: false,
      description: false,
    });
    setAiApplyAllApplied(false);
    clearAllFieldFlash(fieldFlashTimeoutsRef, setAiFlashFields);
    clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    startAiProgress();

    aiSessionRef.current.interacted = true;
    aiSessionRef.current.lastSuggestionStatus = "requested";
    aiSessionRef.current.appliedFields.clear();

    trackAiEvent("ai_metadata_suggestion_requested", {
      selectedCollectionCount: collectionIds.length,
      draftTagCount: parseTagInput(tagsInput).length,
      hasTitleDraft: Boolean(title.trim()),
      hasDescriptionDraft: Boolean(description.trim()),
      promptMode: aiPromptMode,
      outputLanguage: aiOutputLanguage,
      hasUserPrompt: aiPromptMode === "guided" && Boolean(aiUserPrompt.trim()),
    });

    try {
      const [exif, previewImage] = await Promise.all([
        extractExif(file).catch(() => ({})),
        prepareAiSuggestionImage(file).catch(() => file),
      ]);

      const result = await requestMetadataSuggestions({
        image: previewImage,
        exif,
        draft: {
          title,
          location,
          description,
          tags: parseTagInput(tagsInput),
        },
        context: {
          selectedCollectionIds: collectionIds,
          promptMode: aiPromptMode,
          userPrompt: aiPromptMode === "guided" ? aiUserPrompt.trim() : undefined,
          outputLanguage: aiOutputLanguage,
        },
      });

      finishAiProgress();

      if (!result.ok) {
        setAiSuggestions(EMPTY_AI_METADATA_SUGGESTIONS);
        setAiStatus("error");
        setAiError("Suggestions unavailable. Continue with manual upload.");
        aiSessionRef.current.lastSuggestionStatus = "failed";
        trackAiEvent("ai_metadata_suggestion_failed", {
          error: result.error,
        });
        return;
      }

      setAiSuggestions(result.suggestions);
      setAiStatus("success");
      aiSessionRef.current.lastSuggestionStatus = "succeeded";
      trackAiEvent("ai_metadata_suggestion_succeeded", {
        confidence: result.suggestions.confidence,
        tagCount: result.suggestions.tagSuggestions.length,
        personCandidateCount: result.suggestions.personCandidates.length,
        hasTitleSuggestion: Boolean(result.suggestions.titleSuggestion),
        hasLocationSuggestion: Boolean(result.suggestions.locationSuggestion),
        hasDescriptionSuggestion: Boolean(result.suggestions.descriptionSuggestion),
      });
    } catch {
      finishAiProgress();
      setAiSuggestions(EMPTY_AI_METADATA_SUGGESTIONS);
      setAiStatus("error");
      setAiError("Suggestions unavailable. Continue with manual upload.");
      aiSessionRef.current.lastSuggestionStatus = "failed";
      trackAiEvent("ai_metadata_suggestion_failed", {
        error: "AI_SUGGESTION_UNKNOWN_ERROR",
      });
    }
  }

  function markFieldApplied(field: AiAppliedField, source: ApplySource) {
    setAiAppliedFields((current) => ({ ...current, [field]: true }));
    triggerFieldFlash(field);
    aiSessionRef.current.interacted = true;
    aiSessionRef.current.appliedFields.add(field);
    trackAiEvent("ai_metadata_field_applied", {
      field,
      source,
    });
  }

  function handleApplyTitle(source: ApplySource) {
    if (!aiSuggestions.titleSuggestion) return;
    setTitle(aiSuggestions.titleSuggestion);
    markFieldApplied("title", source);
  }

  function handleApplyLocation(source: ApplySource) {
    if (!aiSuggestions.locationSuggestion) return;
    setLocation(aiSuggestions.locationSuggestion);
    markFieldApplied("location", source);
  }

  function handleApplyTags(source: ApplySource) {
    if (aiSuggestions.tagSuggestions.length === 0) return;
    setTagsInput(aiSuggestions.tagSuggestions.join(", "));
    markFieldApplied("tags", source);
  }

  function handleApplyDescription(source: ApplySource) {
    if (!aiSuggestions.descriptionSuggestion) return;
    setDescription(aiSuggestions.descriptionSuggestion);
    markFieldApplied("description", source);
  }

  function handleApplyAll() {
    let appliedAny = false;
    if (aiSuggestions.titleSuggestion) appliedAny = true;
    if (aiSuggestions.locationSuggestion) appliedAny = true;
    if (aiSuggestions.tagSuggestions.length > 0) appliedAny = true;
    if (aiSuggestions.descriptionSuggestion) appliedAny = true;
    handleApplyTitle("all");
    handleApplyLocation("all");
    handleApplyTags("all");
    handleApplyDescription("all");
    if (appliedAny) {
      setAiApplyAllApplied(true);
      triggerApplyAllFlash();
    }
  }

  function handleTitleChange(nextValue: string) {
    clearFieldFlash("title", fieldFlashTimeoutsRef, setAiFlashFields);
    setAiAppliedFields((current) => ({ ...current, title: false }));
    setAiApplyAllApplied(false);
    clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    setTitle(nextValue);
  }

  function handleLocationChange(nextValue: string) {
    clearFieldFlash("location", fieldFlashTimeoutsRef, setAiFlashFields);
    setAiAppliedFields((current) => ({ ...current, location: false }));
    setAiApplyAllApplied(false);
    clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    setLocation(nextValue);
  }

  function handleTagsChange(nextValue: string) {
    clearFieldFlash("tags", fieldFlashTimeoutsRef, setAiFlashFields);
    setAiAppliedFields((current) => ({ ...current, tags: false }));
    setAiApplyAllApplied(false);
    clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    setTagsInput(nextValue);
  }

  function handleDescriptionChange(nextValue: string) {
    clearFieldFlash("description", fieldFlashTimeoutsRef, setAiFlashFields);
    setAiAppliedFields((current) => ({ ...current, description: false }));
    setAiApplyAllApplied(false);
    clearApplyAllFlash(applyAllFlashTimeoutRef, setAiApplyAllFlash);
    setDescription(nextValue);
  }

  function toggleCollection(collectionId: string) {
    setCollectionIds((current) => {
      const checked = current.includes(collectionId);
      const next = checked ? current.filter((id) => id !== collectionId) : [...current, collectionId];
      if (next.length > 0) {
        setCollectionsInvalid(false);
      }
      return next;
    });
  }

  return (
    <form className="space-y-6 rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm md:p-6 lg:p-7" onSubmit={handleSubmit}>
      <header className="border-b border-slate-100 pb-4">
        <h2 className="text-xl font-serif italic text-slate-900">Upload New Frame</h2>
        <p className="mt-1 text-xs uppercase tracking-widest text-slate-400">Metadata & Image Processing</p>
      </header>

      <div className="space-y-6">
        <div
          data-testid="upload-prep-grid"
          className={`grid grid-cols-1 gap-6 ${UPLOAD_LAYOUT_GRID_COLUMNS} xl:items-stretch`}
        >
          <section data-testid="upload-prep-left" className="flex h-full flex-col gap-4">
            <fieldset
              className={`rounded-2xl border p-4 transition-colors ${
                collectionsInvalid ? "border-amber-300 bg-amber-50/60" : "border-slate-200 bg-slate-50/70"
              }`}
              aria-invalid={collectionsInvalid || undefined}
              aria-describedby={collectionsInvalid ? "collections-warning" : categoriesError ? "collections-error" : undefined}
            >
              <legend className="mb-2 block text-[10px] uppercase tracking-widest text-slate-500">Collections</legend>
              <div
                data-testid="collections-shell"
                className={`overflow-hidden rounded-xl border ${collectionsInvalid ? "border-amber-300 bg-white" : "border-slate-200 bg-white"}`}
              >
                <div
                  data-testid="collections-scroll-region"
                  role="group"
                  aria-label="Available collections"
                  className="max-h-40 overflow-y-auto p-2"
                >
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {categories.map((category) => {
                    const checked = collectionIds.includes(category.id);
                    return (
                      <button
                        key={category.id}
                        type="button"
                        aria-pressed={checked}
                        disabled={isLoadingCategories}
                        onClick={() => toggleCollection(category.id)}
                        className={
                          checked
                            ? "flex items-center justify-between gap-3 rounded-xl border border-slate-900 bg-slate-900 px-3 py-2 text-left text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50"
                            : "flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:border-slate-900 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                        }
                      >
                        <span className="truncate">{category.name}</span>
                        <span
                          aria-hidden="true"
                          className={
                            checked
                              ? "h-2.5 w-2.5 rounded-full bg-white"
                              : "h-2.5 w-2.5 rounded-full border border-slate-300 bg-transparent"
                          }
                        />
                      </button>
                    );
                  })}
                  </div>
                </div>
              </div>
              {collectionsInvalid ? (
                <p id="collections-warning" className="mt-2 text-[11px] uppercase tracking-wide text-amber-600">
                  Select at least one collection
                </p>
              ) : null}
              {categoriesError ? (
                <p id="collections-error" className="mt-2 text-[11px] uppercase tracking-wide text-red-500">
                  {categoriesError}
                </p>
              ) : null}
            </fieldset>

            <AiMetadataAssistant
              file={file}
              status={aiStatus}
              error={aiError}
              promptMode={aiPromptMode}
              userPrompt={aiUserPrompt}
              outputLanguage={aiOutputLanguage}
              progressPercent={aiProgressPercent}
              personCandidates={aiSuggestions.personCandidates}
              onGenerate={handleGenerateSuggestions}
              onPromptModeChange={setAiPromptMode}
              onUserPromptChange={setAiUserPrompt}
              onOutputLanguageChange={setAiOutputLanguage}
            />
          </section>

          <aside data-testid="upload-prep-right" className="h-full">
            <section className="flex h-full flex-col space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 shadow-sm">
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">Image</p>
                <p className="text-sm text-slate-600">
                  Choose the source frame before generating AI suggestions or submitting to the archive.
                </p>
              </div>
              <div className="relative min-h-[260px] flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {previewUrl ? (
                  <Image src={previewUrl} alt="Selected preview" fill unoptimized className="object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">No image selected</div>
                )}
              </div>

              <div className="space-y-2">
                <label htmlFor="photo-file" className="block text-[10px] uppercase tracking-widest text-slate-500">
                  Select Image
                </label>
                <input
                  id="photo-file"
                  type="file"
                  accept="image/*"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="hidden"
                  required
                />
                <label
                  htmlFor="photo-file"
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold uppercase tracking-widest text-slate-700 transition hover:border-slate-900 hover:text-slate-900"
                >
                  {file ? "Replace Image" : "Choose Image"}
                </label>
                <p className="truncate text-xs text-slate-500">{file ? file.name : "No file selected"}</p>
              </div>
            </section>
          </aside>
        </div>

        <div
          data-testid="upload-layout-separator"
          role="separator"
          aria-orientation="horizontal"
          className="border-t border-dashed border-slate-300/90"
        />

        {aiStatus === "loading" && aiProgressPercent != null ? (
          <section
            data-testid="ai-review-status"
            className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3"
          >
            <div className="flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.16em] text-slate-500">
              <span>Analyzing Frame</span>
              <span>{aiProgressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-slate-900 transition-all duration-700"
                style={{ width: `${aiProgressPercent}%` }}
              />
            </div>
            <p className="text-sm text-slate-600">
              Reading the frame, grounding with your context, and preparing a cleaner archive draft.
            </p>
          </section>
        ) : null}

        {aiStatus === "success" && aiHasRenderableSuggestions ? (
          <section
            data-testid="ai-review-status"
            className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Suggestions Ready</p>
              <p className="text-sm text-slate-600">
                Review the field drawers below and apply only the parts you want to keep.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              <div className="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white px-3 text-[10px] uppercase tracking-[0.16em] text-slate-500">
                Confidence: <span className="ml-1 font-semibold text-slate-800">{aiSuggestions.confidence}</span>
              </div>
              <button
                type="button"
                onClick={handleApplyAll}
                className={
                  aiApplyAllFlash
                    ? "inline-flex h-8 min-w-[7rem] items-center justify-center rounded-full border border-emerald-600 bg-emerald-600 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition"
                    : aiApplyAllApplied
                      ? "inline-flex h-8 min-w-[7rem] items-center justify-center rounded-full bg-slate-900 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition"
                      : "inline-flex h-8 min-w-[7rem] items-center justify-center rounded-full bg-slate-900 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition hover:bg-slate-800"
                }
              >
                {aiApplyAllApplied ? "Applied" : "Apply All"}
              </button>
            </div>
          </section>
        ) : null}

        <div
          data-testid="upload-edit-grid"
          className={`grid grid-cols-1 gap-6 ${UPLOAD_LAYOUT_GRID_COLUMNS}`}
        >
          <section data-testid="upload-edit-left" className="space-y-5">
            <div
              data-testid="field-panel-tags"
              className={fieldPanelClass(aiFlashFields.tags)}
            >
              <FieldPanelHeader htmlFor="tags" label="Tags (comma separated)" />
              <input
                id="tags"
                value={tagsInput}
                onChange={(event) => handleTagsChange(event.target.value)}
                className={fieldInputClass(aiFlashFields.tags)}
                placeholder="street, night, cinematic"
              />
              <InlineTagSuggestion
                title="Tags Suggestion"
                values={aiSuggestions.tagSuggestions}
                applied={aiAppliedFields.tags}
                flash={aiFlashFields.tags}
                onApply={() => handleApplyTags("single")}
              />
            </div>

            <div
              data-testid="field-panel-description"
              className={fieldPanelClass(aiFlashFields.description)}
            >
              <FieldPanelHeader htmlFor="description" label="Description / Story" />
              <textarea
                id="description"
                value={description}
                onChange={(event) => handleDescriptionChange(event.target.value)}
                rows={6}
                className={fieldTextareaClass(aiFlashFields.description)}
                placeholder="Tell the story behind this frame..."
              />
              <InlineTextSuggestion
                title="Description Suggestion"
                value={aiSuggestions.descriptionSuggestion}
                applied={aiAppliedFields.description}
                flash={aiFlashFields.description}
                onApply={() => handleApplyDescription("single")}
                applyLabel="Apply Description"
              />
            </div>
          </section>

          <aside data-testid="upload-edit-right" className="space-y-5">
            <div
              data-testid="field-panel-title"
              className={fieldPanelClass(aiFlashFields.title)}
            >
              <FieldPanelHeader htmlFor="title" label="Title" />
              <input
                id="title"
                value={title}
                onChange={(event) => handleTitleChange(event.target.value)}
                className={fieldInputClass(aiFlashFields.title)}
                placeholder="e.g. Tokyo Drift"
                required
              />
              <InlineTextSuggestion
                title="Title Suggestion"
                value={aiSuggestions.titleSuggestion}
                applied={aiAppliedFields.title}
                flash={aiFlashFields.title}
                onApply={() => handleApplyTitle("single")}
                applyLabel="Apply Title"
              />
            </div>

            <div
              data-testid="field-panel-location"
              className={fieldPanelClass(aiFlashFields.location)}
            >
              <FieldPanelHeader htmlFor="location" label="Location" />
              <input
                id="location"
                value={location}
                onChange={(event) => handleLocationChange(event.target.value)}
                className={fieldInputClass(aiFlashFields.location)}
                placeholder="e.g. Kyoto, Japan"
              />
              <InlineTextSuggestion
                title="Address Suggestion"
                value={aiSuggestions.locationSuggestion}
                applied={aiAppliedFields.location}
                flash={aiFlashFields.location}
                onApply={() => handleApplyLocation("single")}
                applyLabel="Apply Address"
              />
            </div>
          </aside>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
        <label className="flex items-center gap-2 text-xs uppercase tracking-widest text-slate-500">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(event) => setIsPublished(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-0"
          />
          Publish immediately
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClearForm}
            className="h-10 rounded-full border border-slate-300 px-4 text-[11px] font-bold uppercase tracking-widest text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-900"
          >
            Clear Form
          </button>
          <button
            type="submit"
            disabled={isUploading || !file}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-900 px-6 text-xs font-bold uppercase tracking-widest text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {isUploading ? (
              <>
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin"
                  fill="none"
                >
                  <circle cx="12" cy="12" r="9" className="opacity-30" stroke="currentColor" strokeWidth="2.5" />
                  <path d="M12 3a9 9 0 0 1 9 9" className="opacity-100" stroke="currentColor" strokeWidth="2.5" />
                </svg>
                <span>Processing...</span>
              </>
            ) : (
              <span>Commit to Archive</span>
            )}
          </button>
        </div>
      </div>

      {isUploading && (
        <div className="space-y-2 pt-2">
          <div className="flex justify-between text-[10px] uppercase text-slate-400">
            <span>{progress.message}</span>
            <span>{progress.percent}%</span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-slate-900 transition-all duration-300" style={{ width: `${progress.percent}%` }} />
          </div>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-3 rounded-lg bg-green-50 p-3 text-sm text-green-700">
          <span className="material-symbols-outlined">check_circle</span>
          <span>Frame successfully added to the digital archive.</span>
          <button onClick={() => setSuccess(null)} className="ml-auto underline underline-offset-4">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <span className="material-symbols-outlined">error</span>
          <span>{error}</span>
          <button onClick={reset} className="ml-auto underline underline-offset-4">
            Retry
          </button>
        </div>
      )}
    </form>
  );
}

function clearAiProgress(progressTimeoutsRef: MutableRefObject<BrowserTimeout[]>) {
  progressTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
  progressTimeoutsRef.current = [];
}

function clearFieldFlash(
  field: AiAppliedField,
  fieldFlashTimeoutsRef: MutableRefObject<Record<AiAppliedField, BrowserTimeout | null>>,
  setAiFlashFields: Dispatch<SetStateAction<Record<AiAppliedField, boolean>>>,
) {
  if (fieldFlashTimeoutsRef.current[field]) {
    window.clearTimeout(fieldFlashTimeoutsRef.current[field]!);
    fieldFlashTimeoutsRef.current[field] = null;
  }
  setAiFlashFields((current) => ({ ...current, [field]: false }));
}

function clearAllFieldFlash(
  fieldFlashTimeoutsRef: MutableRefObject<Record<AiAppliedField, BrowserTimeout | null>>,
  setAiFlashFields: Dispatch<SetStateAction<Record<AiAppliedField, boolean>>>,
) {
  (Object.keys(fieldFlashTimeoutsRef.current) as AiAppliedField[]).forEach((field) => {
    if (fieldFlashTimeoutsRef.current[field]) {
      window.clearTimeout(fieldFlashTimeoutsRef.current[field]!);
      fieldFlashTimeoutsRef.current[field] = null;
    }
  });
  setAiFlashFields({
    title: false,
    location: false,
    tags: false,
    description: false,
  });
}

function clearApplyAllFlash(
  applyAllFlashTimeoutRef: MutableRefObject<BrowserTimeout | null>,
  setAiApplyAllFlash: Dispatch<SetStateAction<boolean>>,
) {
  if (applyAllFlashTimeoutRef.current) {
    window.clearTimeout(applyAllFlashTimeoutRef.current);
    applyAllFlashTimeoutRef.current = null;
  }
  setAiApplyAllFlash(false);
}

function fieldPanelClass(flash: boolean) {
  return `rounded-2xl border p-4 transition-all duration-300 ${
    flash ? "border-emerald-500 bg-emerald-50 shadow-[0_0_0_2px_rgba(16,185,129,0.12)]" : "border-slate-200 bg-slate-50/70"
  }`;
}

function fieldInputClass(flash: boolean) {
  return `h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none transition ${
    flash ? "border-emerald-400" : "border-slate-200 focus:border-slate-900"
  }`;
}

function fieldTextareaClass(flash: boolean) {
  return `w-full rounded-xl border bg-white px-3 py-2 text-sm text-slate-900 outline-none transition ${
    flash ? "border-emerald-400" : "border-slate-200 focus:border-slate-900"
  }`;
}

function FieldPanelHeader({
  htmlFor,
  label,
}: {
  htmlFor: string;
  label: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <label htmlFor={htmlFor} className="block text-[10px] uppercase tracking-widest text-slate-500">
        {label}
      </label>
    </div>
  );
}

function InlineTextSuggestion({
  title,
  value,
  applied,
  flash,
  onApply,
  applyLabel,
}: {
  title: string;
  value: string | null;
  applied: boolean;
  flash: boolean;
  onApply: () => void;
  applyLabel: string;
}) {
  if (!value) return null;

  return (
    <InlineSuggestionDrawer title={title} applied={applied} flash={flash} onApply={onApply} applyLabel={applyLabel}>
      <p className="text-sm text-slate-700">{value}</p>
    </InlineSuggestionDrawer>
  );
}

function InlineTagSuggestion({
  title,
  values,
  applied,
  flash,
  onApply,
}: {
  title: string;
  values: string[];
  applied: boolean;
  flash: boolean;
  onApply: () => void;
}) {
  if (values.length === 0) return null;

  return (
    <InlineSuggestionDrawer title={title} applied={applied} flash={flash} onApply={onApply} applyLabel="Apply Tags">
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700"
          >
            {value}
          </span>
        ))}
      </div>
    </InlineSuggestionDrawer>
  );
}

function InlineSuggestionDrawer({
  title,
  applied,
  flash,
  onApply,
  applyLabel,
  children,
}: {
  title: string;
  applied: boolean;
  flash: boolean;
  onApply: () => void;
  applyLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white px-3 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{title}</p>
        <button
          type="button"
          onClick={onApply}
          className={
            flash
              ? "inline-flex h-8 min-w-[7.5rem] shrink-0 items-center justify-center rounded-full border border-emerald-600 bg-emerald-600 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition"
              : applied
                ? "inline-flex h-8 min-w-[7.5rem] shrink-0 items-center justify-center rounded-full bg-slate-900 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition"
                : "inline-flex h-8 min-w-[7.5rem] shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900"
          }
        >
          {applied ? "Applied" : applyLabel}
        </button>
      </div>
      <div className="min-w-0 space-y-2">
        {children}
      </div>
    </div>
  );
}

async function requestMetadataSuggestions(input: AiMetadataSuggestionRequest): Promise<AiMetadataSuggestionResponse> {
  const formData = new FormData();
  formData.set("image", input.image);

  if (input.exif && Object.keys(input.exif).length > 0) {
    formData.set("exif", JSON.stringify(input.exif));
  }

  if (input.draft) {
    formData.set("draft", JSON.stringify(input.draft));
  }

  if (input.context) {
    formData.set("context", JSON.stringify(input.context));
  }

  try {
    const response = await fetch("/api/ai/metadata-suggestions", {
      method: "POST",
      body: formData,
    });

    const payload = (await response.json().catch(() => null)) as AiMetadataSuggestionResponse | null;
    if (payload && typeof payload === "object" && "ok" in payload) {
      return payload;
    }
  } catch {
    // Ignore network details and return a stable fallback.
  }

  return {
    ok: false,
    suggestions: EMPTY_AI_METADATA_SUGGESTIONS,
    error: "AI_SUGGESTION_UNKNOWN_ERROR",
  };
}
