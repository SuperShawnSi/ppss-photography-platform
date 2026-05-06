import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_SESSION_COOKIE, isAdminSessionFresh } from "@/lib/admin-session";

function renderShell(children: ReactNode) {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-4 lg:px-6">
          <AdminSidebar />
        </div>
      </header>
      <div className="mx-auto w-full max-w-[1400px] px-4 py-8 lg:px-6">
        <main className="min-h-[70vh] min-w-0 rounded-[28px] border border-gray-200 bg-white p-6 shadow-sm lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const isTestBypassEnabled =
    process.env.NODE_ENV !== "production" &&
    (process.env.E2E_BYPASS_ADMIN_AUTH === "true" || cookieStore.get("e2e-admin-bypass")?.value === "1");

  if (isTestBypassEnabled) {
    return renderShell(children);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const sessionCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const ttlPassed = !isAdminSessionFresh(sessionCookie);

  if (!user || ttlPassed) {
    redirect("/admin/login");
  }

  return renderShell(children);
}
