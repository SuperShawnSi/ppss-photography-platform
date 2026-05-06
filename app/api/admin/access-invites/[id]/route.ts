import { NextResponse } from "next/server";
import { deriveInviteStatus, normalizeInviteBaseUrl } from "@/lib/access-invite";
import { requireAdminApiUser } from "@/lib/admin-api-auth";
import { createServiceClient } from "@/lib/supabase/service";

type AccessInviteRow = {
  id: string;
  label: string | null;
  token_plain: string | null;
  max_uses: number;
  used_count: number;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
};

function resolveInviteOrigin(requestUrl: string) {
  const explicitBaseUrl = normalizeInviteBaseUrl(process.env.SITE_ACCESS_INVITE_BASE_URL);
  if (explicitBaseUrl) return explicitBaseUrl;

  const publicSiteUrl = normalizeInviteBaseUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (publicSiteUrl) return publicSiteUrl;

  return new URL(requestUrl).origin;
}

function buildInviteUrl(requestUrl: string, token: string) {
  const origin = resolveInviteOrigin(requestUrl);
  return new URL(`/invite/${encodeURIComponent(token)}`, origin).toString();
}

function serializeInvite(row: AccessInviteRow, requestUrl: string) {
  return {
    id: row.id,
    label: row.label,
    inviteUrl: row.token_plain ? buildInviteUrl(requestUrl, row.token_plain) : null,
    maxUses: row.max_uses,
    usedCount: row.used_count,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    status: deriveInviteStatus(row),
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

  const payload = (await request.json().catch(() => ({}))) as { action?: unknown };
  const action = payload.action === "activate" ? "activate" : "revoke";

  const { data, error } = await supabase
    .from("access_invites")
    .update({
      revoked_at: action === "revoke" ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .select("id,label,token_plain,max_uses,used_count,expires_at,revoked_at,last_used_at,created_at")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "INVITE_UPDATE_FAILED" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  return NextResponse.json({ invite: serializeInvite(data as AccessInviteRow, request.url) }, { status: 200 });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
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

  const { data, error } = await supabase.from("access_invites").delete().eq("id", id).select("id").maybeSingle();

  if (error) {
    return NextResponse.json({ error: "INVITE_DELETE_FAILED" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id }, { status: 200 });
}
