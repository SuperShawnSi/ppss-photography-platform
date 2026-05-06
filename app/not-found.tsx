import Link from "next/link";
import { NotFoundAutoRedirectCountdown } from "@/components/shared/NotFoundAutoRedirectCountdown";

export default function NotFound() {
  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-background px-4 py-8 md:min-h-screen md:px-12 md:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_16%_18%,rgba(148,163,184,0.2),transparent_42%),radial-gradient(circle_at_82%_80%,rgba(148,163,184,0.16),transparent_48%)]"
      />

      <section className="relative z-10 w-full max-w-2xl rounded-xl border border-border/80 bg-background/85 p-6 text-center shadow-[0_28px_60px_-38px_rgba(0,0,0,0.55)] backdrop-blur-sm md:rounded-2xl md:p-10">
        <h1 className="mt-6 font-serif text-4xl italic tracking-tight text-foreground sm:text-5xl">
          Frame Not Found
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-text-soft sm:text-base">
          The page you opened is unavailable or has been moved. You can jump
          back to the gallery or continue from the archive filters.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex w-40 justify-center items-center rounded-full border border-border px-5 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-foreground hover:text-background"
          >
            Back Home
          </Link>
          <Link
            href="/categories"
            className="inline-flex w-40 justify-center items-center rounded-full border border-border px-5 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-foreground transition-colors hover:bg-foreground hover:text-background"
          >
            Open Archive
          </Link>
        </div>

        <NotFoundAutoRedirectCountdown seconds={8} href="/" />
      </section>
    </main>
  );
}
