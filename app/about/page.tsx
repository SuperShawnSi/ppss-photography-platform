import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { AboutPortrait } from "@/components/about/AboutPortrait";

export const metadata: Metadata = {
  title: "About",
};

export default function AboutPage() {
  const contactEmail = "supershawnsi@gmail.com";
  const githubUrl = "https://github.com/SuperShawnSi";
  const xiaohongshuUrl = "https://www.xiaohongshu.com/user/profile/60ab4fb3000000000101d3e2";
  const aboutImageSrc = "/api/about-image";

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <Navbar />

      <main className="flex-grow flex flex-col justify-center px-6 py-24 transition-colors duration-200 md:px-12 lg:px-20">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-12 overflow-hidden lg:grid-cols-2 lg:items-center lg:gap-24">
          {/* Left Column: Image */}
          <div className="relative flex w-full justify-center lg:justify-self-end">
            <div className="w-full max-w-md animate-fade-up">
              <div className="rounded-xl border border-black/45 p-[1.5px] shadow-[0_26px_56px_-32px_rgba(0,0,0,0.5)] transition-colors duration-200 dark:border-white/35">
                <AboutPortrait src={aboutImageSrc} alt="Photographer Portrait" />
              </div>
            </div>
          </div>

          {/* Right Column: Text Content */}
          <div className="flex w-full flex-col justify-center lg:justify-self-start">
            <div className="mx-auto w-full max-w-2xl animate-fade-in-soft delay-200 lg:mx-0 lg:max-w-xl">
              <span className="mb-4 inline-block text-sm font-medium tracking-[0.3em] text-foreground/60 uppercase transition-colors duration-200 dark:text-foreground/50">
                About Me
              </span>
              <h1 className="mb-8 text-4xl font-light italic leading-tight tracking-tight text-foreground transition-colors duration-200 md:text-5xl lg:text-6xl">
                The Engineer &<br />
                The Lens
              </h1>
              <div className="space-y-6 text-lg font-light leading-relaxed text-text-soft transition-colors duration-200 md:text-xl md:leading-loose">
                <p>
                  By day, I navigate the structured logic of Computer Science,
                  building systems where every variable has a place. By light, I
                  capture the quiet moments that often go unnoticed, finding
                  beauty in the unstructured chaos of the world.
                </p>
                <p>
                  This portfolio is a collection of visual field notes across
                  different focal lengths. 50mm is still my anchor, but I also
                  work across wider and longer perspectives when the scene asks
                  for it. The best frames are still the unplanned ones.
                </p>
              </div>

              <div className="mt-12 flex flex-col gap-8 border-t border-border pt-8 transition-colors duration-200 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex flex-col gap-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-text-soft transition-colors duration-200">
                    Contact
                  </span>
                  <a
                    className="text-base text-foreground hover:text-primary transition-colors"
                    href={`mailto:${contactEmail}`}
                  >
                    {contactEmail}
                  </a>
                </div>
                <div className="shrink-0 flex items-center gap-6">
                  <a
                    className="group inline-flex h-8 items-center gap-2 whitespace-nowrap text-text-soft hover:text-foreground transition-colors"
                    href={githubUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span className="material-symbols-outlined leading-none text-[20px] group-hover:text-primary transition-colors">
                      code
                    </span>
                    <span className="text-sm leading-none">GitHub</span>
                  </a>
                  <a
                    className="group inline-flex h-8 items-center gap-2 whitespace-nowrap text-text-soft hover:text-foreground transition-colors"
                    href={xiaohongshuUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span className="material-symbols-outlined leading-none text-[20px] group-hover:text-primary transition-colors">
                      photo_camera
                    </span>
                    <span className="text-sm leading-none">Red Note</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-border bg-background px-4 py-10 md:px-12 lg:px-20">
        <div className="flex w-full items-center justify-start">
          <p className="text-text-soft text-[10px] font-bold tracking-widest uppercase transition-colors duration-200 animate-fade-in-soft delay-400">
            © {new Date().getFullYear()} Shaowen Si (Shawn). All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
