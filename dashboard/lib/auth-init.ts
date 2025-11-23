/**
 * Authentication initialization utilities
 * Used for first-time setup and admin user creation
 */

import { isDatabaseEmpty, createUser, getUserByEmail } from './auth-db';

export interface InitialUserConfig {
  email: string;
  name: string;
  password: string;
  role?: string;
}

/**
 * Initialize the authentication system with an admin user if needed
 * @param config Initial admin user configuration
 * @returns True if user was created, false if system already initialized
 */
export async function initializeAuth(config: InitialUserConfig): Promise<boolean> {
  try {
    // Check if database is empty
    const isEmpty = await isDatabaseEmpty();

    if (!isEmpty) {
      console.log('[Auth Init] Authentication system already initialized');
      return false;
    }

    // Create initial admin user
    const adminUser = await createUser(
      config.email,
      config.name,
      config.password,
      config.role || 'admin'
    );

    if (adminUser) {
      console.log('[Auth Init] Created initial admin user:', adminUser.email);
      return true;
    }

    return false;
  } catch (error) {
    console.error('[Auth Init] Failed to initialize authentication:', error);
    throw error;
  }
}

/**
 * Ensure a default admin user exists (for development/testing)
 * @returns True if admin exists or was created
 */
export async function ensureDefaultAdmin(): Promise<boolean> {
  const defaultAdmin = {
    email: process.env.DEFAULT_ADMIN_EMAIL || 'admin@openmemory.local',
    name: process.env.DEFAULT_ADMIN_NAME || 'Admin',
    password: process.env.DEFAULT_ADMIN_PASSWORD || 'admin123',
    role: 'admin'
  };

  try {
    // Check if admin already exists
    const existingAdmin = await getUserByEmail(defaultAdmin.email);

    if (existingAdmin) {
      console.log('[Auth Init] Default admin already exists');
      return true;
    }

    // Check if database is empty before creating
    const isEmpty = await isDatabaseEmpty();

    if (!isEmpty) {
      console.log('[Auth Init] Database not empty but default admin missing');
      return false;
    }

    // Create default admin
    const adminUser = await createUser(
      defaultAdmin.email,
      defaultAdmin.name,
      defaultAdmin.password,
      defaultAdmin.role
    );

    if (adminUser) {
      console.log('[Auth Init] Created default admin user:', adminUser.email);
      console.log('[Auth Init] ⚠️  IMPORTANT: Change the default admin password immediately!');
      return true;
    }

    return false;
  } catch (error) {
    console.error('[Auth Init] Failed to ensure default admin:', error);
    return false;
  }
}

/**
 * Check if the authentication system needs initialization
 * @returns True if system needs initialization (no users exist)
 */
export async function needsInitialization(): Promise<boolean> {
  try {
    return await isDatabaseEmpty();
  } catch (error) {
    console.error('[Auth Init] Failed to check initialization status:', error);
    // If we can't check, assume it needs initialization
    return true;
  }
}