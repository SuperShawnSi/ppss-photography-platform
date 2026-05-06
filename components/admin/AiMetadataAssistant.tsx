"use client";
import type { AiMetadataPersonCandidate } from "@/lib/ai/metadata-suggestion-contract";

export type AiMetadataAssistantStatus = "idle" | "loading" | "success" | "error";
export type AiMetadataPromptMode = "auto" | "guided";
export type AiMetadataOutputLanguage = "zh-CN" | "en";

type AiMetadataAssistantProps = {
  file: File | null;
  status: AiMetadataAssistantStatus;
  error: string | null;
  promptMode: AiMetadataPromptMode;
  userPrompt: string;
  outputLanguage: AiMetadataOutputLanguage;
  progressPercent: number | null;
  personCandidates: AiMetadataPersonCandidate[];
  onGenerate: () => void;
  onPromptModeChange: (mode: AiMetadataPromptMode) => void;
  onUserPromptChange: (value: string) => void;
  onOutputLanguageChange: (language: AiMetadataOutputLanguage) => void;
};

export function AiMetadataAssistant({
  file,
  status,
  error,
  promptMode,
  userPrompt,
  outputLanguage,
  personCandidates,
  onGenerate,
  onPromptModeChange,
  onUserPromptChange,
  onOutputLanguageChange,
}: AiMetadataAssistantProps) {
  const isBusy = status === "loading";
  const promptDisabled = promptMode === "auto";

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-live="polite">
      <div className="space-y-1">
        <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">AI Analyze</p>
        <p className="text-sm text-slate-600">
          Use the frame, current draft, and optional prompt context to prepare a reviewable suggestion set.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <div data-testid="ai-control-grid" className="grid gap-3 md:grid-cols-2 md:items-end">
          <fieldset className="space-y-2">
            <legend className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Analysis Mode</legend>
            <div className="flex flex-wrap gap-2 text-xs text-slate-700">
              <label
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 ${
                  promptMode === "auto" ? "border-slate-900 bg-white text-slate-900" : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <input
                  type="radio"
                  name="analysis-mode"
                  checked={promptMode === "auto"}
                  onChange={() => onPromptModeChange("auto")}
                />
                <span>Auto</span>
              </label>
              <label
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 ${
                  promptMode === "guided" ? "border-slate-900 bg-white text-slate-900" : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <input
                  type="radio"
                  name="analysis-mode"
                  checked={promptMode === "guided"}
                  onChange={() => onPromptModeChange("guided")}
                />
                <span>Guided</span>
              </label>
            </div>
          </fieldset>

          <div className="space-y-2">
            <label htmlFor="ai-output-language" className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">
              Output Language
            </label>
            <select
              id="ai-output-language"
              value={outputLanguage}
              onChange={(event) => onOutputLanguageChange(event.target.value as AiMetadataOutputLanguage)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-slate-900"
            >
              <option value="zh-CN">中文</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="ai-analysis-prompt" className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">
            Analysis Prompt
          </label>
          <textarea
            id="ai-analysis-prompt"
            value={userPrompt}
            onChange={(event) => onUserPromptChange(event.target.value)}
            rows={3}
            disabled={promptDisabled}
            className={`w-full resize-none rounded-xl border px-3 py-2 text-sm outline-none transition ${
              promptDisabled
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                : "border-slate-200 bg-white text-slate-900 focus:border-slate-900"
            }`}
            placeholder="例如：我在黄金海岸拍了这张照片，图中人物是张三。"
          />
          <p className="text-xs text-slate-500">
            {promptDisabled
              ? "Switch to Guided mode to add optional context for this analysis."
              : "Only used for this analysis. It will not be saved with the photo."}
          </p>
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={!file || isBusy}
          className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Generate Suggestions
        </button>
      </div>

      {personCandidates.length > 0 ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Person References</h4>
            <span className="text-[10px] uppercase tracking-[0.16em] text-slate-400">Reference only</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {personCandidates.map((candidate) => (
              <span
                key={candidate.id}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700"
              >
                <span>{candidate.displayName}</span>
                <span className="uppercase tracking-[0.12em] text-slate-400">{candidate.confidence}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {status === "error" && error ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{error}</div>
      ) : null}
    </section>
  );
}
