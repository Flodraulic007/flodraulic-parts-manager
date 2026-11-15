import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

/** Ends the session (used when an account was renamed or deactivated) and returns to sign-in. */
export async function GET(request: Request) {
  const res = NextResponse.redirect(new URL("/login", request.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
