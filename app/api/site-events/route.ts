import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import {
  getRequestIp,
  isAllowedSiteEventType,
  sanitizeSiteEventMetadata,
  sanitizeSiteEventPath,
  sanitizeUserAgent,
} from "@/lib/site-events";

export const runtime = "nodejs";

type SiteEventPayload = {
  eventType?: unknown;
  path?: unknown;
  metadata?: unknown;
};

export async function POST(request: Request) {
  let payload: SiteEventPayload = {};
  try {
    payload = (await request.json()) as SiteEventPayload;
  } catch {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  if (!isAllowedSiteEventType(payload.eventType)) {
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  const path = sanitizeSiteEventPath(payload.path);
  const metadata = sanitizeSiteEventMetadata(payload.metadata);
  const requestIp = getRequestIp(request.headers);
  const userAgent = sanitizeUserAgent(request.headers.get("user-agent"));

  try {
    const supabase = createServiceClient();
    await supabase.from("site_events").insert({
      event_type: payload.eventType,
      path,
      metadata,
      request_ip: requestIp ?? null,
      user_agent: userAgent ?? null,
    });
  } catch {
    // Ignore tracking failures.
  }

  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
