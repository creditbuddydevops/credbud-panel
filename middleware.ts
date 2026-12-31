import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { safeRedirectPath } from "./lib/redirect";

function applySecurityHeaders(response: NextResponse): NextResponse {
  const isProd = process.env.NODE_ENV === "production";

  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  response.headers.set("X-XSS-Protection", "0");
  // M-12 fix: add COOP (allows Google Sign-In popup) and CORP
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");

  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com";

  const csp = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https: blob:",
    "media-src 'self' https: blob:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com wss://*.firebaseio.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");

  response.headers.set("Content-Security-Policy", csp);

  if (isProd) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
  }

  return response;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPublicAsset =
    pathname.startsWith("/_next") ||
    pathname.startsWith("/static") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt";

  if (isPublicAsset) {
    return NextResponse.next();
  }

  const isPublicRoute =
    pathname === "/login" ||
    pathname === "/invite" ||
    pathname === "/status" ||
    pathname === "/delete-account" ||
    pathname === "/api/public/status" ||
    pathname === "/api/auth/session" ||
    pathname === "/api/team/invite" ||
    pathname === "/api/team/invite/accept" ||
    pathname === "/api/health-check" ||
    pathname === "/api/ingest" ||
    pathname === "/api/media/public" ||
    pathname === "/api/mobile/otp/send" ||
    pathname === "/api/mobile/otp/verify" ||
    pathname === "/api/mobile/account/summary" ||
    pathname === "/api/mobile/account/delete" ||
    pathname === "/api/mobile/account/link-google";

  if (isPublicRoute) {
    return applySecurityHeaders(NextResponse.next());
  }

  const sessionCookie = request.cookies.get("__session")?.value;
  const hasSessionCookie = Boolean(sessionCookie && sessionCookie.length >= 32);

  // Step 1-only routes (allowed after password/Google sign-in, before 2FA completes)
  const isMfaStepRoute =
    pathname === "/verify-2fa" ||
    pathname.startsWith("/api/auth/2fa/");

  if (isMfaStepRoute) {
    if (!hasSessionCookie) {
      if (pathname.startsWith("/api/")) {
        return applySecurityHeaders(
          NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        );
      }
      return applySecurityHeaders(NextResponse.redirect(new URL("/login", request.url)));
    }
    return applySecurityHeaders(NextResponse.next());
  }

  // All protected routes require BOTH Step 1 (__session) AND Step 2 (__mfa) cookies
  const mfaCookie = request.cookies.get("__mfa")?.value;
  const hasMfaCookie = Boolean(mfaCookie && mfaCookie.includes(".") && mfaCookie.length >= 40);

  if (pathname.startsWith("/api/")) {
    if (!hasSessionCookie) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      );
    }
    if (!hasMfaCookie) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Two-step verification required", code: "MFA_REQUIRED" },
          { status: 401 }
        )
      );
    }
    return applySecurityHeaders(NextResponse.next());
  }

  if (!hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    const nextPath = safeRedirectPath(pathname, "/");
    if (nextPath !== "/") {
      loginUrl.searchParams.set("redirect", nextPath);
    }
    return applySecurityHeaders(NextResponse.redirect(loginUrl));
  }

  if (!hasMfaCookie) {
    const mfaUrl = new URL("/verify-2fa", request.url);
    const nextPath = safeRedirectPath(pathname, "/");
    if (nextPath !== "/") {
      mfaUrl.searchParams.set("redirect", nextPath);
    }
    return applySecurityHeaders(NextResponse.redirect(mfaUrl));
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
