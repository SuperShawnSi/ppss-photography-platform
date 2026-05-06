import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiMetadataAssistant } from "../../components/admin/AiMetadataAssistant";

function renderAssistant(overrides: Partial<ComponentProps<typeof AiMetadataAssistant>> = {}) {
  const onGenerate = vi.fn();
  const onPromptModeChange = vi.fn();
  const onUserPromptChange = vi.fn();
  const onOutputLanguageChange = vi.fn();

  render(
    <AiMetadataAssistant
      file={new File(["img"], "frame.jpg", { type: "image/jpeg" })}
      status="idle"
      error={null}
      promptMode="auto"
      userPrompt=""
      outputLanguage="zh-CN"
      progressPercent={null}
      personCandidates={[]}
      onGenerate={onGenerate}
      onPromptModeChange={onPromptModeChange}
      onUserPromptChange={onUserPromptChange}
      onOutputLanguageChange={onOutputLanguageChange}
      {...overrides}
    />,
  );

  return {
    onGenerate,
    onPromptModeChange,
    onUserPromptChange,
    onOutputLanguageChange,
  };
}

describe("AiMetadataAssistant", () => {
  afterEach(() => {
    cleanup();
  });

  it("disables generation until a file is selected", () => {
    renderAssistant({ file: null });
    expect(screen.getByRole("button", { name: /generate suggestions/i })).toBeDisabled();
  });

  it("keeps the prompt field mounted and only enables it in guided mode", () => {
    const onPromptModeChange = vi.fn();
    const onUserPromptChange = vi.fn();
    const onOutputLanguageChange = vi.fn();

    function Harness() {
      const [promptMode, setPromptMode] = useState<"auto" | "guided">("auto");
      const [userPrompt, setUserPrompt] = useState("");
      const [outputLanguage, setOutputLanguage] = useState<"zh-CN" | "en">("zh-CN");

      return (
        <AiMetadataAssistant
          file={new File(["img"], "frame.jpg", { type: "image/jpeg" })}
          status="idle"
          error={null}
          promptMode={promptMode}
          userPrompt={userPrompt}
          outputLanguage={outputLanguage}
          progressPercent={null}
          personCandidates={[]}
          onGenerate={vi.fn()}
          onPromptModeChange={(value) => {
            onPromptModeChange(value);
            setPromptMode(value);
          }}
          onUserPromptChange={(value) => {
            onUserPromptChange(value);
            setUserPrompt(value);
          }}
          onOutputLanguageChange={(value) => {
            onOutputLanguageChange(value);
            setOutputLanguage(value);
          }}
        />
      );
    }

    render(<Harness />);

    const promptField = screen.getByLabelText(/analysis prompt/i);
    expect(promptField).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/guided/i));
    expect(screen.getByLabelText(/analysis prompt/i)).toBeEnabled();

    fireEvent.change(screen.getByLabelText(/analysis prompt/i), {
      target: { value: "我在黄金海岸拍了这张照片" },
    });
    fireEvent.change(screen.getByLabelText(/output language/i), {
      target: { value: "en" },
    });

    expect(onPromptModeChange).toHaveBeenCalledWith("guided");
    expect(onUserPromptChange).toHaveBeenCalledWith("我在黄金海岸拍了这张照片");
    expect(onOutputLanguageChange).toHaveBeenCalledWith("en");
  });

  it("keeps loading progress out of the AI analyze card", () => {
    renderAssistant({
      status: "loading",
      progressPercent: 55,
    });

    expect(screen.queryByText(/analyzing frame/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/55%/i)).not.toBeInTheDocument();
  });

  it("keeps review status out of the AI analyze card", () => {
    renderAssistant({
      status: "success",
    });

    expect(screen.getByTestId("ai-control-grid")).toBeInTheDocument();
    expect(screen.queryByText(/suggestions ready/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /apply all/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/ai review/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/address suggestion/i)).not.toBeInTheDocument();
  });

  it("renders person references and non-blocking errors", () => {
    renderAssistant({
      status: "error",
      error: "Suggestions unavailable. Continue with manual upload.",
      personCandidates: [{ id: "p1", displayName: "Akari Sato", confidence: "medium" }],
    });

    expect(screen.getByText("Akari Sato")).toBeInTheDocument();
    expect(screen.getByText(/manual upload/i)).toBeInTheDocument();
  });
});
