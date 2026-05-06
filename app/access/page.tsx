import type { Metadata } from "next";
import { normalizeNextPath } from "@/lib/access-gate";
import { AccessGateForm } from "@/components/access/AccessGateForm";

export const metadata: Metadata = {
  title: "Access",
};

type AccessPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AccessPage({ searchParams }: AccessPageProps) {
  const rawParams = await searchParams;
  const rawNext = Array.isArray(rawParams.next) ? rawParams.next[0] : rawParams.next;
  const rawError = Array.isArray(rawParams.error) ? rawParams.error[0] : rawParams.error;
  const rawInviteError = Array.isArray(rawParams.invite) ? rawParams.invite[0] : rawParams.invite;

  const nextPath = normalizeNextPath(rawNext);
  const initialError =
    rawError === "invalid" || rawError === "misconfigured" || rawError === "rate_limited"
      ? rawError
      : null;
  const initialInviteError =
    rawInviteError === "invalid_token" ||
    rawInviteError === "revoked" ||
    rawInviteError === "expired" ||
    rawInviteError === "exhausted" ||
    rawInviteError === "tab_closed"
      ? rawInviteError
      : null;

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-background px-4 py-8 md:min-h-screen md:px-12 md:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(148,163,184,0.18),transparent_45%),radial-gradient(circle_at_84%_82%,rgba(148,163,184,0.14),transparent_48%)]"
      />

      <section className="relative z-10 w-full max-w-xl rounded-xl border border-border/80 bg-background/85 p-5 shadow-[0_28px_60px_-38px_rgba(0,0,0,0.55)] backdrop-blur-sm md:rounded-2xl md:p-10">
        <h1 className="mt-1 text-center font-serif italic tracking-tight text-foreground text-[clamp(2.2rem,6vw,3.5rem)] md:mt-2">
          PP@SS
        </h1>
        <p className="mt-3 text-center text-sm font-light leading-relaxed text-text-soft sm:text-base md:mt-4 md:text-lg">
          This portfolio is protected. Enter your invite key to continue.
        </p>

        <AccessGateForm
          nextPath={nextPath}
          initialError={initialError}
          initialInviteError={initialInviteError}
        />
      </section>
    </main>
  );
}
