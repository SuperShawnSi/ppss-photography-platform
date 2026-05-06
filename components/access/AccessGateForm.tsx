"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AccessKeyField } from "@/components/access/AccessKeyField";

type AccessErrorCode = "invalid" | "misconfigured" | "rate_limited" | null;
type AccessInviteErrorCode = "invalid_token" | "revoked" | "expired" | "exhausted" | "tab_closed" | null;
type InlineStatus = "success" | "error" | "warn" | "info" | null;
type SubmitPhase = "idle" | "verifying" | "accepted";
type StatusMessage = { tone: InlineStatus; lines: string[] };

export function AccessGateForm({
  nextPath,
  initialError,
  initialInviteError,
}: {
  nextPath: string;
  initialError: AccessErrorCode;
  initialInviteError: AccessInviteErrorCode;
}) {
  const router = useRouter();
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>("idle");
  const [errorCode, setErrorCode] = useState<AccessErrorCode>(initialError);
  const [inviteErrorCode, setInviteErrorCode] = useState<AccessInviteErrorCode>(initialInviteError);
  const [keyValue, setKeyValue] = useState("");
  const [inlineStatus, setInlineStatus] = useState<StatusMessage | null>(null);
  const isSubmitting = submitPhase !== "idle";

  useEffect(() => {
    if (!errorCode && !inviteErrorCode) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("error") && !url.searchParams.has("invite")) return;
    url.searchParams.delete("error");
    url.searchParams.delete("invite");
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, "", next);
  }, [errorCode, inviteErrorCode]);

  const status = useMemo(() => {
    if (inlineStatus) {
      return inlineStatus;
    }
    if (submitPhase === "verifying") {
      return {
        tone: "info" as const,
        lines: ["Verifying key..."],
      };
    }
    if (submitPhase === "accepted") {
      return {
        tone: "success" as const,
        lines: ["Access granted. Entering archive..."],
      };
    }
    if (inviteErrorCode === "exhausted") {
      return {
        tone: "error" as const,
        lines: ["Invite used up. Request a new link."],
      };
    }
    if (inviteErrorCode === "expired") {
      return {
        tone: "error" as const,
        lines: ["Invite expired. Request a new link."],
      };
    }
    if (inviteErrorCode === "revoked") {
      return {
        tone: "error" as const,
        lines: ["Invite disabled. Request a new link."],
      };
    }
    if (inviteErrorCode === "invalid_token") {
      return {
        tone: "error" as const,
        lines: ["Invalid invite link."],
      };
    }
    if (inviteErrorCode === "tab_closed") {
      return {
        tone: "error" as const,
        lines: ["Invite session ended. Reopen invite link."],
      };
    }
    if (errorCode === "invalid") {
      return {
        tone: "error" as const,
        lines: ["Invalid key."],
      };
    }
    if (errorCode === "misconfigured") {
      return {
        tone: "warn" as const,
        lines: ["Access gate is not configured."],
      };
    }
    if (errorCode === "rate_limited") {
      return {
        tone: "warn" as const,
        lines: ["Too many attempts. Try again later."],
      };
    }
    return null;
  }, [errorCode, inlineStatus, inviteErrorCode, submitPhase]);

  const submitLabel =
    submitPhase === "verifying"
      ? "Verifying Key..."
      : submitPhase === "accepted"
        ? "Entering Archive..."
        : "Enter Archive";

  return (
    <form
      method="post"
      action="/api/access/verify"
      noValidate
      className="mt-6 space-y-3 md:mt-8"
      onSubmit={async (event) => {
        if (isSubmitting) {
          event.preventDefault();
          return;
        }
        const form = event.currentTarget;
        const submittedKey = String(new FormData(form).get("key") ?? "").trim();
        if (!submittedKey) {
          event.preventDefault();
          setInlineStatus({
            tone: "warn",
            lines: ["Please enter your key."],
          });
          setSubmitPhase("idle");
          return;
        }
        event.preventDefault();
        setInlineStatus(null);
        setErrorCode(null);
        setInviteErrorCode(null);
        setSubmitPhase("verifying");
        try {
          const requestData = new FormData();
          requestData.set("key", submittedKey);
          requestData.set("next", nextPath);
          const response = await fetch("/api/access/verify", {
            method: "POST",
            body: requestData,
            headers: {
              "x-access-client": "1",
            },
            credentials: "same-origin",
          });
          const payload = (await response.json()) as {
            ok: boolean;
            error?: AccessErrorCode;
            nextPath?: string;
            retryAfterSeconds?: number;
          };
          if (!response.ok || !payload.ok) {
            setSubmitPhase("idle");
            if (payload.error === "rate_limited") {
              const retrySeconds = Number(payload.retryAfterSeconds ?? 0);
              const retryMinutes = retrySeconds > 0 ? Math.ceil(retrySeconds / 60) : 1;
              setInlineStatus({
                tone: "warn",
                lines: [`Too many attempts. Retry in ${retryMinutes} min.`],
              });
              setErrorCode(null);
            } else {
              setErrorCode(payload.error ?? "invalid");
            }
            return;
          }
          setSubmitPhase("accepted");
          router.push(payload.nextPath || nextPath);
        } catch {
          setSubmitPhase("idle");
          setErrorCode("invalid");
        }
      }}
    >
      <input type="hidden" name="next" value={nextPath} />

      <AccessKeyField
        value={keyValue}
        onValueChange={(nextValue) => {
          setKeyValue(nextValue);
          if (inlineStatus) setInlineStatus(null);
          if (errorCode) setErrorCode(null);
          if (inviteErrorCode) setInviteErrorCode(null);
        }}
      />

      <div className="mx-auto h-10 w-full max-w-md">
        {status ? (
          <p
            aria-live="polite"
            className={`flex h-full w-full items-center justify-center rounded-lg px-3 text-center font-mono text-[10px] uppercase tracking-[0.1em] md:text-[11px] ${
              status.tone === "success"
                ? "border border-emerald-300/70 bg-emerald-500/8 text-emerald-500"
                : status.tone === "info"
                  ? "border border-sky-300/70 bg-sky-500/8 text-sky-500"
                  : status.tone === "warn"
                    ? "border border-amber-300/70 bg-amber-500/8 text-amber-500"
                    : "border border-red-300/70 bg-red-500/6 text-red-500"
            }`}
          >
            <span className="flex flex-col items-center justify-center leading-tight">
              {status.lines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </span>
          </p>
        ) : null}
      </div>

      <div className="flex justify-center">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex h-11 items-center justify-center rounded-full border border-border px-6 font-mono text-[11px] uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-60 md:h-10 md:w-auto"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
