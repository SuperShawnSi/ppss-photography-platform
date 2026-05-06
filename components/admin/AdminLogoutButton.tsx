"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function AdminLogoutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogout() {
    setIsSubmitting(true);

    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      await fetch("/api/admin/session", { method: "DELETE" });
    } finally {
      router.replace("/admin/login");
      router.refresh();
      setIsSubmitting(false);
    }
  }

  return (
    <button
      type="button"
      className={
        compact
          ? "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-rose-200/90 bg-rose-50/70 px-4 text-xs font-semibold uppercase tracking-[0.16em] text-rose-700 shadow-sm transition-colors duration-150 hover:bg-rose-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
          : "mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200/90 bg-rose-50/70 px-3 py-2.5 text-sm font-medium text-rose-700 shadow-sm transition-colors duration-150 hover:bg-rose-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
      }
      onClick={handleLogout}
      disabled={isSubmitting}
    >
      <span className="material-symbols-outlined text-[16px] leading-none [font-variation-settings:'FILL'_0,'wght'_550,'GRAD'_0,'opsz'_20]">
        logout
      </span>
      <span>{isSubmitting ? "Signing out..." : "Sign Out"}</span>
    </button>
  );
}
