import { NextResponse } from "next/server";
import { ACCESS_GATE_INVITE_COOKIE } from "@/lib/access-gate";

export async function POST() {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(ACCESS_GATE_INVITE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
