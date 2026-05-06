import { NextResponse } from "next/server";
import {
  ACCESS_GATE_COOKIE,
  ACCESS_GATE_INVITE_COOKIE,
  ACCESS_GATE_TTL_SECONDS,
  createAccessGateCookieValue,
  normalizeNextPath,
  verifySubmittedAccessKey,
} from "@/lib/access-gate";
import {
  clearAccessFailures,
  getAccessRateLimitState,
  registerAccessFailure,
} from "@/lib/access-rate-limit";

type AccessVerifyError = "invalid" | "misconfigured" | "rate_limited";

function buildAccessRedirectUrl(requestUrl: string, nextPath: string, error?: AccessVerifyError) {
  const url = new URL("/access", requestUrl);
  url.searchParams.set("next", nextPath);
  if (error) url.searchParams.set("error", error);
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

function createClientRateKey(request: Request): string {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent")?.trim() || "unknown";
  return `${ip}:${userAgent}`;
}

function buildJsonError(nextPath: string, error: AccessVerifyError, retryAfterSeconds?: number) {
  return NextResponse.json(
    {
      ok: false,
      error,
      nextPath,
      retryAfterSeconds,
    },
    { status: error === "rate_limited" ? 429 : error === "misconfigured" ? 500 : 401 }
  );
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const submittedKey = String(formData.get("key") ?? "");
  const nextPath = normalizeNextPath(String(formData.get("next") ?? "/"));
  const wantsJson = request.headers.get("x-access-client") === "1";
  const clientKey = createClientRateKey(request);

  const rateLimitState = getAccessRateLimitState(clientKey);
  if (!rateLimitState.allowed) {
    if (wantsJson) {
      return buildJsonError(nextPath, "rate_limited", rateLimitState.retryAfterSeconds);
    }
    const response = NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "rate_limited"));
    response.headers.set("Retry-After", String(rateLimitState.retryAfterSeconds));
    return response;
  }

  const isValidKey = await verifySubmittedAccessKey(submittedKey);
  if (!isValidKey) {
    const latestRateState = registerAccessFailure(clientKey);
    if (!latestRateState.allowed) {
      if (wantsJson) {
        return buildJsonError(nextPath, "rate_limited", latestRateState.retryAfterSeconds);
      }
      const response = NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "rate_limited"));
      response.headers.set("Retry-After", String(latestRateState.retryAfterSeconds));
      return response;
    }
    if (wantsJson) {
      return buildJsonError(nextPath, "invalid");
    }
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "invalid"));
  }
  clearAccessFailures(clientKey);

  const cookieValue = await createAccessGateCookieValue();
  if (!cookieValue) {
    if (wantsJson) {
      return buildJsonError(nextPath, "misconfigured");
    }
    return NextResponse.redirect(buildAccessRedirectUrl(request.url, nextPath, "misconfigured"));
  }

  const response = wantsJson
    ? NextResponse.json({
        ok: true,
        nextPath,
      })
    : NextResponse.redirect(new URL(nextPath, request.url));
  response.cookies.set(ACCESS_GATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_GATE_TTL_SECONDS,
  });
  response.cookies.set(ACCESS_GATE_INVITE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
