import { Navbar } from "@/components/layout/Navbar";
import { LoadingPill } from "@/components/shared/LoadingPill";

export default function CategoriesLoading() {
  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <Navbar />

      <main className="mx-auto max-w-[1400px] w-full px-6 py-32 md:px-12 lg:px-20">
        <div className="mb-10 flex justify-center">
          <LoadingPill label="Loading archive filters..." size="sm" />
        </div>

        <header className="mb-24 animate-fade-up">
          <div className="h-3 w-44 rounded bg-foreground/10" />
          <div className="mt-4 h-16 w-72 max-w-[82vw] rounded bg-foreground/12 md:h-20 md:w-[24rem]" />
        </header>

        <div className="grid grid-cols-1 gap-24 lg:grid-cols-[1.2fr_0.8fr]">
          <section className="animate-fade-up delay-100">
            <div className="min-h-[32rem] border-t border-border xl:min-h-[42rem]">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={`category-loading-${index}`} className="border-b border-border/40 py-5 xl:py-8">
                  <div className="h-9 w-[78%] rounded bg-foreground/10 xl:h-11" />
                </div>
              ))}
            </div>
          </section>

          <section className="animate-fade-up delay-200">
            <div className="space-y-4 border-t border-border pt-4">
              <div className="h-10 w-full rounded-full border border-border/70 bg-background/80" />
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: 10 }).map((_, index) => (
                  <div key={`tag-loading-${index}`} className="h-8 rounded-full border border-border/70 bg-foreground/[0.05]" />
                ))}
              </div>
              <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="h-10 rounded-full border border-border/70 bg-foreground/[0.05]" />
                <div className="h-10 rounded-full border border-border/70 bg-foreground/[0.05]" />
                <div className="h-10 rounded-full border border-border/70 bg-foreground/[0.05]" />
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
