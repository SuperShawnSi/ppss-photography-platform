import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_GATE_COOKIE,
  ACCESS_GATE_INVITE_COOKIE,
  isAccessGateCookieValid,
  normalizeNextPath,
} from "@/lib/access-gate";

const STATIC_FILE_REGEX = /\.[^/]+$/;
const ACCESS_BYPASS_PATHS = new Set([
  "/access",
  "/api/access/verify",
  "/api/access/invite-tab/reset",
  "/favicon.ico",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  "/icon.png",
  "/apple-icon.png",
]);

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isInvitePath = pathname.startsWith("/invite/");
  const isTestBypassEnabled =
    process.env.NODE_ENV !== "production" &&
    pathname.startsWith("/admin") &&
    (process.env.E2E_BYPASS_ADMIN_AUTH === "true" || request.cookies.get("e2e-admin-bypass")?.value === "1");

  const isStaticAsset = pathname.startsWith("/_next") || pathname.startsWith("/icons/") || STATIC_FILE_REGEX.test(pathname);
  if (!isStaticAsset && !ACCESS_BYPASS_PATHS.has(pathname) && !isInvitePath) {
    if (isTestBypassEnabled) {
      return NextResponse.next();
    }
    const gateCookie = request.cookies.get(ACCESS_GATE_COOKIE)?.value;
    const inviteGateCookie = request.cookies.get(ACCESS_GATE_INVITE_COOKIE)?.value;
    const hasPrimaryAccess = await isAccessGateCookieValid(gateCookie);
    const hasInviteAccess = hasPrimaryAccess ? false : await isAccessGateCookieValid(inviteGateCookie);
    if (!hasPrimaryAccess && !hasInviteAccess) {
      const accessUrl = new URL("/access", request.url);
      accessUrl.searchParams.set("next", normalizeNextPath(`${pathname}${search}`));
      return NextResponse.redirect(accessUrl);
    }
  }

  if (!pathname.startsWith("/admin")) {
    return NextResponse.next();
  }

  if (pathname === "/admin/login") {
    return NextResponse.next();
  }

  if (isTestBypassEnabled) {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.redirect(createAdminLoginRedirectUrl(request.url, pathname, search));
  }

  const response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies) => {
        cookies.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return NextResponse.redirect(createAdminLoginRedirectUrl(request.url, pathname, search));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};

function createAdminLoginRedirectUrl(baseUrl: string, pathname: string, search: string): URL {
  const url = new URL("/admin/login", baseUrl);
  const nextPath = `${pathname}${search}`;
  url.searchParams.set("next", nextPath);
  return url;
}
