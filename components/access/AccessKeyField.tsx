"use client";

import { useState } from "react";

type AccessKeyFieldProps = {
  value?: string;
  onValueChange?: (value: string) => void;
};

export function AccessKeyField({ value, onValueChange }: AccessKeyFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative mx-auto w-full max-w-md">
      <input
        name="key"
        type={visible ? "text" : "password"}
        required={false}
        value={value}
        autoFocus
        autoComplete="current-password"
        onChange={(event) => onValueChange?.(event.target.value)}
        className="w-full rounded-xl border border-border bg-background/90 px-12 py-3 text-center font-mono text-sm tracking-[0.12em] text-foreground outline-none transition-colors placeholder:text-sm placeholder:tracking-[0.12em] placeholder:text-text-soft/70 focus:border-foreground/60 md:text-base md:tracking-[0.16em] md:placeholder:text-base md:placeholder:tracking-[0.16em]"
        placeholder="ENTER YOUR KEY"
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide key" : "Show key"}
        className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-text-soft transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-border"
      >
        <span className="material-symbols-outlined text-[18px] leading-none">
          {visible ? "visibility_off" : "visibility"}
        </span>
      </button>
    </div>
  );
}
