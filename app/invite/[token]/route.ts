import { NextResponse } from "next/server";
import {
  ACCESS_GATE_COOKIE,
  ACCESS_GATE_INVITE_COOKIE,
  ACCESS_GATE_TTL_SECONDS,
  createAccessGateCookieValue,
  normalizeNextPath,
} from "@/lib/access-gate";
import { hashAccessInviteToken } from "@/lib/access-invite";
import { createServiceClient } from "@/lib/supabase/service";

type AccessInviteRow = {
  id: string;
  max_uses: number;
  used_count: number;
  expires_at: string;
  revoked_at: string | null;
};

type InviteLogStatus = "success" | "failed";

type InviteLogReason =
  | "consumed"
  | "invalid_token"
  | "revoked"
  | "expired"
  | "exhausted"
  | "race_conflict"
  | "misconfigured"
  | "service_error";

type AccessVerifyError = "invalid" | "misconfigured";
type AccessInviteError = "invalid_token" | "revoked" | "expired" | "exhausted";

function buildAccessRedirectUrl(
  requestUrl: string,
  nextPath: string,
  error: AccessVerifyError,
  inviteError?: AccessInviteError,
) {
  const url = new URL("/access", requestUrl);
  url.searchParams.set("next", nextPath);
  url.searchParams.set("error", error);
  if (inviteError) {
    url.searchParams.set("invite", inviteError);
  }
  return url;
}

function getClientIp(request: Request): string {
  const candidates = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-real-ip"),
    request.headers.get("x-forwarded-for")?.split(",")[0],
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0],
  ];
  for (const candidate of candidates) {
    const normalized = candidate?.trim();
    if (normalized) return normalized;
  }
  return "unknown";
}

function isSpeculativeInviteRequest(request: Request) {
  const purpose = request.headers.get("purpose")?.toLowerCase() ?? "";
  const secPurpose = request.headers.get("sec-purpose")?.toLowerCase() ?? "";
  const mozPurpose = request.headers.get("x-moz")?.toLowerCase() ?? "";
  const secFetchMode = request.headers.get("sec-fetch-mode")?.toLowerCase() ?? "";
  const secFetchDest = request.headers.get("sec-fetch-dest")?.toLowerCase() ?? "";

  if (purpose.includes("prefetch") || purpose.includes("prerender")) return true;
  if (secPurpose.includes("prefetch") || secPurpose.includes("prerender")) return true;
  if (mozPurpose.includes("prefetch")) return true;
  if (secFetchMode === "no-cors" && secFetchDest === "empty") return true;
  return false;
}

async function logInviteAttempt({
  supabase,
  inviteId,
  status,
  reason,
  request,
  nextPath,
}: {
  supabase: ReturnType<typeof createServiceClient>;
  inviteId: string | null;
  status: InviteLogStatus;
  reason: InviteLogReason;
  request: Request;
  nextPath: string;
}) {
  try {
    await supabase.from("access_invite_logs").insert({
      invite_id: inviteId,
      status,
      reason,
      request_ip: getClientIp(request),
      user_agent: request.headers.get("user-agent")?.slice(0, 255) ?? null,
      next_path: nextPath,
    });
  } catch {
    // Ignore logging failures.
  }
}

function buildSpeculativeResponse() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function HEAD() {
  return buildSpeculativeResponse();
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (isSpeculativeInviteRequest(request)) {
    return buildSpeculativeResponse();
  }

  const { token } = await params;
  const nextPath = normalizeNextPath(new URL(request.url).searchParams.get("next") ?? "/");

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "misconfigured"));
  }

  const cookieValue = await createAccessGateCookieValue();
  if (!cookieValue) {
    await logInviteAttempt({
      supabase,
      inviteId: null,
      status: "failed",
      reason: "misconfigured",
      request,
      nextPath,
    });
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "misconfigured"));
  }

  const trimmedToken = token.trim();
  if (!trimmedToken) {
    await logInviteAttempt({
      supabase,
      inviteId: null,
      status: "failed",
      reason: "invalid_token",
      request,
      nextPath,
    });
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "invalid", "invalid_token"));
  }

  const tokenHash = await hashAccessInviteToken(trimmedToken);
  const { data, error } = await supabase
    .from("access_invites")
    .select("id,max_uses,used_count,expires_at,revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle<AccessInviteRow>();

  if (error || !data) {
    await logInviteAttempt({
      supabase,
      inviteId: null,
      status: "failed",
      reason: error ? "service_error" : "invalid_token",
      request,
      nextPath,
    });
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "invalid", "invalid_token"));
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  if (data.revoked_at) {
    await logInviteAttempt({
      supabase,
      inviteId: data.id,
      status: "failed",
      reason: "revoked",
      request,
      nextPath,
    });
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "invalid", "revoked"));
  }

  if (new Date(data.expires_at).getTime() <= nowMs) {
    await logInviteAttempt({
      supabase,
      inviteId: data.id,
      status: "failed",
      reason: "expired",
      request,
      nextPath,
    });
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "invalid", "expired"));
  }

  if (data.used_count >= data.max_uses) {
    await logInviteAttempt({
      supabase,
      inviteId: data.id,
      status: "failed",
      reason: "exhausted",
      request,
      nextPath,
    });
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "invalid", "exhausted"));
  }

  const { data: updated, error: consumeError } = await supabase
    .from("access_invites")
    .update({
      used_count: data.used_count + 1,
      last_used_at: nowIso,
    })
    .eq("id", data.id)
    .eq("used_count", data.used_count)
    .is("revoked_at", null)
    .gt("expires_at", nowIso)
    .lt("used_count", data.max_uses)
    .select("id")
    .maybeSingle();

  if (consumeError || !updated) {
    await logInviteAttempt({
      supabase,
      inviteId: data.id,
      status: "failed",
      reason: consumeError ? "service_error" : "race_conflict",
      request,
      nextPath,
    });
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "invalid", "exhausted"));
  }

  await logInviteAttempt({
    supabase,
    inviteId: data.id,
    status: "success",
    reason: "consumed",
    request,
    nextPath,
  });

  const redirectUrl = new URL(nextPath, request.url);
  redirectUrl.searchParams.set("from_invite", "1");
  const response = NextResponse.redirect(redirectUrl);
  response.cookies.set(ACCESS_GATE_INVITE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_GATE_TTL_SECONDS,
  });
  response.cookies.set(ACCESS_GATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
