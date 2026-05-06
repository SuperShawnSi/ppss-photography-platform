"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const INVITE_TAB_FLAG_KEY = "pp_invite_tab_access_v1";

function normalizeNextPath(pathname: string, search: string) {
  const nextPath = `${pathname}${search}`;
  if (!nextPath.startsWith("/") || nextPath.startsWith("//")) return "/";
  return nextPath;
}

export function InviteTabSessionGuard({ inviteAccessActive }: { inviteAccessActive: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!inviteAccessActive) return;
    if (!pathname) return;

    const params = new URLSearchParams(searchParams.toString());
    const fromInvite = params.get("from_invite") === "1";

    if (fromInvite) {
      sessionStorage.setItem(INVITE_TAB_FLAG_KEY, "1");
      params.delete("from_invite");
      const nextSearch = params.toString();
      const nextUrl = nextSearch ? `${pathname}?${nextSearch}` : pathname;
      window.history.replaceState(window.history.state, "", nextUrl);
      return;
    }

    const hasTabFlag = sessionStorage.getItem(INVITE_TAB_FLAG_KEY) === "1";
    if (hasTabFlag) return;

    if (pathname === "/access") {
      void fetch("/api/access/invite-tab/reset", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
      });
      return;
    }

    const currentSearch = searchParams.toString();
    const nextPath = normalizeNextPath(pathname, currentSearch ? `?${currentSearch}` : "");
    const accessUrl = new URL("/access", window.location.origin);
    accessUrl.searchParams.set("next", nextPath);
    accessUrl.searchParams.set("error", "invalid");
    accessUrl.searchParams.set("invite", "tab_closed");

    void fetch("/api/access/invite-tab/reset", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
    }).finally(() => {
      window.location.replace(accessUrl.toString());
    });
  }, [inviteAccessActive, pathname, searchParams]);

  return null;
}
