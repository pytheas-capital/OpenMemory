import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  getUserByEmail as dbGetUserByEmail,
  updateLastLogin
} from "@/lib/auth-db";

// Validation schema for credentials
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// Get user from database with security checks
async function getUserByEmail(email: string) {
  try {
    const user = await dbGetUserByEmail(email);

    if (!user) {
      return null;
    }

    // CRITICAL: Check if user is active (prevents deactivated users from logging in)
    if (!user.active) {
      console.error("[Auth] Inactive user login attempt");
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name || "User",
      password: user.password_hash,
    };
  } catch (error) {
    console.error("[Auth] Database error during authentication");
    return null;
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        try {
          // Validate input
          const parsedCredentials = loginSchema.safeParse(credentials);

          if (!parsedCredentials.success) {
            // Generic error - don't reveal validation details
            console.error("[Auth] Login failed - validation");
            return null;
          }

          const { email, password } = parsedCredentials.data;

          // Get user from database
          const user = await getUserByEmail(email);

          if (!user) {
            // Generic error - don't reveal if user exists
            console.error("[Auth] Login failed - user lookup");
            return null;
          }

          // Verify password
          const passwordMatch = await bcrypt.compare(password, user.password);

          if (!passwordMatch) {
            // Generic error - don't reveal password was wrong
            console.error("[Auth] Login failed - invalid credentials");
            return null;
          }

          // Update last login timestamp
          try {
            await updateLastLogin(user.id);
          } catch (error) {
            // Don't fail login if timestamp update fails
            console.error("[Auth] Failed to update last login timestamp");
          }

          // Return user object for JWT
          return {
            id: user.id,
            email: user.email,
            name: user.name,
          };
        } catch (error) {
          console.error("[Auth] Authentication error");
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // Initial sign in
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
      }
      return token;
    },
    async session({ session, token }) {
      // Send properties to the client
      if (token) {
        session.user.id = token.id as string;
        session.user.email = token.email as string;
        session.user.name = token.name as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  debug: process.env.NODE_ENV === "development",
});