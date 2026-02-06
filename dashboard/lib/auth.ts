import { betterAuth } from "better-auth";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { Pool } from "pg";
import { getPool, getSchema } from "./db";
import { getUserByEmail } from "./auth-db";

// Validate required environment variables at runtime (skip during build)
const SECRET = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || "";

// Only validate during runtime, not during build
if (typeof window === 'undefined' && process.env.NODE_ENV !== 'test') {
  // Check if we're in build phase by looking for NEXT_PHASE
  const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';

  if (!isBuildPhase) {
    if (!SECRET) {
      throw new Error(
        "Missing required environment variable: NEXTAUTH_SECRET or AUTH_SECRET\n" +
        "Generate one with: openssl rand -base64 32"
      );
    }

    if (SECRET.length < 32) {
      throw new Error(
        "NEXTAUTH_SECRET must be at least 32 characters long for security.\n" +
        "Current length: " + SECRET.length + " characters\n" +
        "Generate a strong secret with: openssl rand -base64 32"
      );
    }
  }
}

// Helper function to get and validate base URL
// This function is called at runtime to ensure we read the latest environment variables
function getBaseURL(): string {
  // IMPORTANT: This must be a full URL (with protocol and domain), not a relative path
  let baseURL = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_NEXTAUTH_URL;

  // Fallback to default if not set
  if (!baseURL) {
    baseURL = "http://localhost:3000/ui";
    if (process.env.NODE_ENV === 'production') {
      console.warn('[Auth Config] NEXTAUTH_URL not set in production, using default:', baseURL);
    }
  }

  // Validate baseURL format (must be a full URL, not a relative path)
  if (!baseURL.startsWith('http://') && !baseURL.startsWith('https://')) {
    const error = `Invalid NEXTAUTH_URL: "${baseURL}". Must be a full URL starting with http:// or https://`;
    console.error('[Auth Config]', error);
    console.error('[Auth Config] Available environment variables:', {
      NEXTAUTH_URL: process.env.NEXTAUTH_URL,
      NEXT_PUBLIC_NEXTAUTH_URL: process.env.NEXT_PUBLIC_NEXTAUTH_URL,
      NODE_ENV: process.env.NODE_ENV,
    });
    throw new Error(error);
  }

  // Additional validation: try to parse as URL to ensure it's valid
  try {
    new URL(baseURL);
  } catch (e) {
    const error = `Invalid URL format for NEXTAUTH_URL: "${baseURL}"`;
    console.error('[Auth Config]', error, e);
    throw new Error(error);
  }

  return baseURL;
}

// Get base URL at initialization time
const BASE_URL = getBaseURL();

// Log configuration for debugging
console.log('[Auth Config] Initializing BetterAuth with baseURL:', BASE_URL);

export const auth = betterAuth({
  // Base URL for the auth API - BetterAuth will serve at /api/auth/*
  baseURL: BASE_URL,

  // Secret for signing tokens
  secret: SECRET,

  // Trust host for reverse proxy (Kubernetes ingress)
  trustedOrigins: [
    process.env.NEXTAUTH_URL || "http://localhost:3000/ui",
    "https://memory.treso2.com",
    "https://memory.treso2.com/ui",
  ],

  // Customize table names to match our existing schema
  user: {
    modelName: "dashboard_users",
    fields: {
      emailVerified: "email_verified",
      createdAt: "created_at",
      updatedAt: "updated_at",
      image: "avatar_url",
    },
  },

  session: {
    modelName: "user_sessions",
    fields: {
      userId: "user_id",
      expiresAt: "expires_at",
      ipAddress: "ip_address",
      userAgent: "user_agent",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    expiresIn: 60 * 60 * 24 * 30, // 30 days in seconds
    updateAge: 60 * 60 * 24, // Update session every 24 hours
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60 * 24 * 30, // Match session expiry
    },
  },

  account: {
    modelName: "user_accounts",
    fields: {
      userId: "user_id",
      accountId: "account_id",
      providerId: "provider_id",
      accessToken: "access_token",
      refreshToken: "refresh_token",
      accessTokenExpiresAt: "access_token_expires_at",
      refreshTokenExpiresAt: "refresh_token_expires_at",
      idToken: "id_token",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },

  verification: {
    modelName: "verification_tokens",
    fields: {
      expiresAt: "expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },

  // Hooks to enforce business logic
  hooks: {
    // Validate user is active before allowing sign-in
    before: createAuthMiddleware(async (ctx) => {
      // Only check for sign-in requests
      if (ctx.path === "/sign-in/email" && ctx.method === "POST") {
        const email = ctx.body?.email;

        if (email) {
          const user = await getUserByEmail(email);

          if (user && !user.active) {
            throw new APIError("UNAUTHORIZED", {
              message: "Account has been deactivated. Please contact support.",
            });
          }
        }
      }
    }),
  },

  // Database connection using PostgreSQL Pool
  // BetterAuth will create tables: user, session, account, verification
  // Our migration maps these to: dashboard_users, user_sessions, user_accounts, verification_tokens
  database: getPool(),

  // Email and password authentication
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    // Disable sign up - only allow sign in with existing users
    disableSignUp: true,
    autoSignIn: false,
    // Custom password validation
    minPasswordLength: 8,
  },

  // Advanced options
  advanced: {
    // Enable secure cookies in production
    useSecureCookies: process.env.NODE_ENV === "production",

    // Disable cross-subdomain cookies for security
    crossSubDomainCookies: {
      enabled: false,
    },
  },
});

// Export types for use in the app
export type Session = typeof auth.$Infer.Session.session;
export type User = typeof auth.$Infer.Session.user;
