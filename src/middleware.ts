import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
};

const PROTECTED_PATHS = ["/org", "/hub", "/dashboard"];
const AUTH_PATHS = ["/login", "/signup"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtectedPath = PROTECTED_PATHS.some(
    (path) => pathname.startsWith(path) || pathname === path
  );
  
  const isAuthPath = AUTH_PATHS.some(
    (path) => pathname.startsWith(path) || pathname === path
  );

  const hasSessionCookie = request.cookies.has("intelliproctor-session");

  // Redirect unauthenticated users away from protected areas
  if (isProtectedPath && !hasSessionCookie) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  // Redirect authenticated users away from login/signup pages
  if (isAuthPath && hasSessionCookie) {
    const hubUrl = request.nextUrl.clone();
    hubUrl.pathname = "/hub";
    return NextResponse.redirect(hubUrl);
  }

  return NextResponse.next();
}
