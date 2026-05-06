import { NextResponse } from "next/server";
import { requireAdminApiUser } from "@/lib/admin-api-auth";
import { createServiceClient } from "@/lib/supabase/service";

type AccessInviteUsageRow = {
  id: number;
  created_at: string;
  next_path: string | null;
  request_ip: string | null;
};

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function parseLimit(raw: string | null) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return 30;
  const normalized = Math.floor(value);
  if (normalized < 1) return 1;
  if (normalized > 200) return 200;
  return normalized;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAdminApiUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "INVALID_ID" }, { status: 400 });
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return NextResponse.json({ error: "SERVICE_NOT_CONFIGURED" }, { status: 500 });
  }

  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"));

  const { data, error } = await supabase
    .from("access_invite_logs")
    .select("id,created_at,next_path,request_ip")
    .eq("invite_id", id)
    .eq("status", "success")
    .eq("reason", "consumed")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ error: "USAGE_QUERY_FAILED" }, { status: 500 });
  }

  const items = ((data ?? []) as AccessInviteUsageRow[]).map((row) => ({
    id: row.id,
    usedAt: row.created_at,
    nextPath: row.next_path,
    requestIp: row.request_ip,
  }));

  return NextResponse.json({ items }, { status: 200 });
}
