import { Suspense } from "react";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { LoadingPill } from "@/components/shared/LoadingPill";

export const metadata = {
  title: "Admin Sign In",
};

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <section className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-gray-900">Admin Login</h1>
        <p className="mt-2 text-sm text-gray-600">Sign in with your Supabase account to continue.</p>
        <Suspense
          fallback={
            <div className="mt-6 flex justify-center">
              <LoadingPill label="Loading sign-in form..." size="sm" />
            </div>
          }
        >
          <AdminLoginForm />
        </Suspense>
      </section>
    </main>
  );
}
