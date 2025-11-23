import type { NextAuthConfig } from "next-auth";

// Edge-compatible configuration (no bcrypt or heavy dependencies)
export const authConfig = {
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  jwt: {
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [], // Providers are added in auth.ts
  
  // Only trust host in development - improves CSRF protection
  trustHost: process.env.NODE_ENV === "development",
  
  // Secure cookie configuration
  cookies: {
    sessionToken: {
      name: process.env.NODE_ENV === "production"
        ? "__Secure-next-auth.session-token"
        : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  
  // Add redirect protection to prevent open redirect vulnerabilities
  callbacks: {
    async redirect({ url, baseUrl }) {
      // Only allow redirects to same origin
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      if (new URL(url).origin === baseUrl) return url;
      return baseUrl;
    },
  },
  
  secret: process.env.NEXTAUTH_SECRET,
} satisfies NextAuthConfig;