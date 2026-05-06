import { createServiceClient } from "@/lib/supabase/service";
import type { SiteEventInsert } from "@/lib/site-events";

export async function recordSiteEventServer(event: SiteEventInsert): Promise<void> {
  try {
    const supabase = createServiceClient();
    await supabase.from("site_events").insert(event);
  } catch {
    // Never block runtime flow for telemetry failures.
  }
}
