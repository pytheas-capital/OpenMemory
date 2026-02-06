"use client";

import { createAuthClient } from "better-auth/react";

// Get the base URL for the auth client
// Must always be an absolute URL, never a relative path
function getAuthClientBaseURL(): string {
  // Client-side: use window.location.origin
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/ui`;
  }

  // Server-side (SSR): use NEXTAUTH_URL from environment
  // This is critical - BetterAuth requires an absolute URL
  const nextAuthUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_NEXTAUTH_URL;

  if (nextAuthUrl) {
    return nextAuthUrl;
  }

  // Last resort fallback for local development
  return "http://localhost:3000/ui";
}

// BetterAuth client configuration
// Uses absolute URLs to ensure same-origin requests (no CORS issues)
export const authClient = createAuthClient({
  baseURL: getAuthClientBaseURL(),
});

// Export hooks for use in components
export const {
  signIn,
  signOut,
  signUp,
  useSession,
} = authClient;
