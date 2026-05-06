import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_SESSION_COOKIE, isAdminSessionFresh } from "@/lib/admin-session";

export async function requireAdminApiUser() {
  const cookieStore = await cookies();
  const adminSessionRaw = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!isAdminSessionFresh(adminSessionRaw)) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user ?? null;
}
