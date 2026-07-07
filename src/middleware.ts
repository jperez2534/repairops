import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/",
  "/api/health",
  "/api/ready",
  "/request-maintenance",
  "/vendor/job",
  "/owner/approve",
  "/api/intake",
  "/api/vendor",
  "/api/owner",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPublic = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );

  if (isPublic) {
    return NextResponse.next();
  }

  // TODO: Validate session/JWT from auth provider
  // For dev, set AUTH_DEV_USER_ID in .env
  if (pathname.startsWith("/dashboard") || pathname.startsWith("/api/work-orders")) {
    const hasDevAuth = process.env.AUTH_DEV_USER_ID;
    if (process.env.NODE_ENV === "development" && hasDevAuth) {
      return NextResponse.next();
    }
    // In production, redirect unauthenticated users to login
    // return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
