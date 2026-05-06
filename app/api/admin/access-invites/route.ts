import { NextResponse } from "next/server";
import {
  clampInviteHours,
  clampInviteMaxUses,
  createAccessInviteToken,
  deriveInviteStatus,
  hashAccessInviteToken,
  normalizeInviteBaseUrl,
  sanitizeInviteLabel,
} from "@/lib/access-invite";
import { normalizeNextPath } from "@/lib/access-gate";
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

function serializeInvite(row: AccessInviteRow, requestUrl: string) {
  const inviteUrl = row.token_plain ? buildInviteUrl(requestUrl, row.token_plain, "/") : null;
  return {
    id: row.id,
    label: row.label,
    maxUses: row.max_uses,
    usedCount: row.used_count,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    status: deriveInviteStatus(row),
    inviteUrl,
  };
}

function resolveInviteOrigin(requestUrl: string) {
  const explicitBaseUrl = normalizeInviteBaseUrl(process.env.SITE_ACCESS_INVITE_BASE_URL);
  if (explicitBaseUrl) return explicitBaseUrl;

  const publicSiteUrl = normalizeInviteBaseUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (publicSiteUrl) return publicSiteUrl;

  return new URL(requestUrl).origin;
}

function buildInviteUrl(requestUrl: string, token: string, nextPath: string) {
  const origin = resolveInviteOrigin(requestUrl);
  const url = new URL(`/invite/${encodeURIComponent(token)}`, origin);
  if (nextPath !== "/") {
    url.searchParams.set("next", nextPath);
  }
  return url.toString();
}

export async function GET(request: Request) {
  const user = await requireAdminApiUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return NextResponse.json({ error: "SERVICE_NOT_CONFIGURED" }, { status: 500 });
  }

  const { data, error } = await supabase
    .from("access_invites")
    .select("id,label,token_plain,max_uses,used_count,expires_at,revoked_at,last_used_at,created_at")
    .order("created_at", { ascending: false })
    .limit(60);

  if (error) {
    return NextResponse.json({ error: "INVITE_QUERY_FAILED" }, { status: 500 });
  }

  const items = ((data ?? []) as AccessInviteRow[]).map((row) => serializeInvite(row, request.url));
  return NextResponse.json({ items }, { status: 200 });
}

export async function POST(request: Request) {
  const user = await requireAdminApiUser();
  if (!user) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return NextResponse.json({ error: "SERVICE_NOT_CONFIGURED" }, { status: 500 });
  }

  const payload = (await request.json().catch(() => ({}))) as {
    label?: unknown;
    expiresInHours?: unknown;
    maxUses?: unknown;
    nextPath?: unknown;
  };

  const label = sanitizeInviteLabel(payload.label);
  const expiresInHours = clampInviteHours(payload.expiresInHours);
  const maxUses = clampInviteMaxUses(payload.maxUses);
  const nextPath = normalizeNextPath(typeof payload.nextPath === "string" ? payload.nextPath : "/");

  const token = createAccessInviteToken();
  const tokenHash = await hashAccessInviteToken(token);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from("access_invites")
    .insert({
      label,
      token_plain: token,
      token_hash: tokenHash,
      max_uses: maxUses,
      used_count: 0,
      expires_at: expiresAt,
      created_by_user_id: user.id,
    })
    .select("id,label,token_plain,max_uses,used_count,expires_at,revoked_at,last_used_at,created_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "INVITE_CREATE_FAILED" }, { status: 500 });
  }

  return NextResponse.json(
    {
      invite: serializeInvite(data as AccessInviteRow, request.url),
      inviteUrl: buildInviteUrl(request.url, token, nextPath),
    },
    { status: 201 },
  );
}
