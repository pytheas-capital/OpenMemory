import { cookies, headers } from "next/headers";
import { cache } from "react";
import { auth } from "./auth";
import type { Session, User } from "./auth";

/**
 * Server-side session validation utility
 * This runs in Node.js runtime (server components/API routes)
 * NOT in Edge Runtime (middleware)
 */

/**
 * Get the current session with full validation
 * Cached per request to avoid multiple database lookups
 */
export const getSession = cache(async (): Promise<{ session: Session; user: User } | null> => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    return session;
  } catch (error) {
    console.error("[Session] Error getting session:", error);
    return null;
  }
});

/**
 * Require authentication - throws if not authenticated
 * Use this in server components or API routes that require auth
 */
export async function requireAuth(): Promise<{ session: Session; user: User }> {
  const sessionData = await getSession();

  if (!sessionData) {
    throw new Error("Unauthorized");
  }

  return sessionData;
}

/**
 * Get current user or null
 */
export async function getCurrentUser(): Promise<User | null> {
  const sessionData = await getSession();
  return sessionData?.user || null;
}

/**
 * Check if user is authenticated
 */
export async function isAuthenticated(): Promise<boolean> {
  const sessionData = await getSession();
  return !!sessionData;
}
