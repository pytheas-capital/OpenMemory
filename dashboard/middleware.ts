import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Define public routes that don't require authentication
// Note: basePath '/ui' is already stripped by Next.js before middleware runs
const publicRoutes = [
  "/login",
  "/api/auth",     // BetterAuth endpoints (default path)
  "/health",       // Health check endpoint for Kubernetes probes
  "/favicon.ico",
  "/_next",
  "/static",
];

// Check if the path is public
function isPublicPath(path: string): boolean {
  return publicRoutes.some((route) => path.startsWith(route));
}

/**
 * Edge-compatible middleware for authentication and security headers
 * Only checks for session cookie presence - full validation happens server-side
 */
export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Check for BetterAuth session cookie (edge-compatible check)
  // The actual session validation happens in server components/API routes
  const sessionCookie = request.cookies.get('better-auth.session_token');

  // Debug: Log all cookies to see what's available
  if (!sessionCookie) {
    console.log('[Middleware] No session cookie found for path:', pathname);
    console.log('[Middleware] Available cookies:', Array.from(request.cookies.getAll()).map(c => c.name).join(', '));

    // No session cookie - redirect to login
    // IMPORTANT: Use nextUrl.clone() to preserve basePath configuration
    // Next.js strips basePath before middleware but clone() ensures it's added back
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("callbackUrl", pathname);

    return NextResponse.redirect(loginUrl);
  }

  console.log('[Middleware] Session cookie found, allowing access to:', pathname);

  // Create response with security headers
  const response = NextResponse.next();

  // Add security headers to all authenticated routes
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  // Add HSTS header in production
  if (process.env.NODE_ENV === 'production') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }

  return response;
}

export const config = {
  // Match all routes except static files and api/auth
  // This includes the root path "/" to ensure index page is protected
  matcher: [
    "/",
    "/((?!api/auth|_next/static|_next/image|favicon.ico|public).*)",
  ],
};
