import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { query, queryOne, getSchema } from './db';

// Type definitions
export interface DashboardUser {
  id: string;
  email: string;
  name: string | null;
  password_hash: string;
  role: string;
  active: boolean;
  created_at: bigint;
  updated_at: bigint;
  last_login_at: bigint | null;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  active: boolean;
  created_at: bigint;
  updated_at: bigint;
  last_login_at: bigint | null;
}

/**
 * Get a user by email address
 * @param email The email address to search for
 * @returns User object or null if not found
 */
export async function getUserByEmail(email: string): Promise<DashboardUser | null> {
  const schema = getSchema();
  const sql = `
    SELECT id, email, name, password_hash, role, active,
           created_at, updated_at, last_login_at
    FROM "${schema}"."dashboard_users"
    WHERE email = $1
  `;

  try {
    const user = await queryOne<DashboardUser>(sql, [email.toLowerCase()]);
    return user;
  } catch (error) {
    console.error('[Auth DB] Error getting user by email:', error);
    return null;
  }
}

/**
 * Get a user by ID
 * @param id The user ID to search for
 * @returns User object or null if not found
 */
export async function getUserById(id: string): Promise<DashboardUser | null> {
  const schema = getSchema();
  const sql = `
    SELECT id, email, name, password_hash, role, active,
           created_at, updated_at, last_login_at
    FROM "${schema}"."dashboard_users"
    WHERE id = $1
  `;

  try {
    const user = await queryOne<DashboardUser>(sql, [id]);
    return user;
  } catch (error) {
    console.error('[Auth DB] Error getting user by ID:', error);
    return null;
  }
}

/**
 * Create a new user
 * @param email User's email address
 * @param name User's display name
 * @param password Plain text password to be hashed
 * @param role User role (default: 'user')
 * @returns Created user object without password_hash
 */
export async function createUser(
  email: string,
  name: string,
  password: string,
  role: string = 'user'
): Promise<PublicUser | null> {
  const schema = getSchema();

  // Hash the password with bcrypt (10 rounds)
  const passwordHash = await bcrypt.hash(password, 10);

  // Generate UUID for the user
  const userId = uuidv4();
  const now = Date.now();

  const sql = `
    INSERT INTO "${schema}"."dashboard_users"
    (id, email, name, password_hash, role, active, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, email, name, role, active, created_at, updated_at, last_login_at
  `;

  try {
    const user = await queryOne<PublicUser>(sql, [
      userId,
      email.toLowerCase(),
      name,
      passwordHash,
      role,
      true, // active by default
      now,
      now
    ]);

    return user;
  } catch (error: any) {
    if (error.code === '23505') { // Unique constraint violation
      console.error('[Auth DB] User with this email already exists');
      throw new Error('User with this email already exists');
    }
    console.error('[Auth DB] Error creating user:', error);
    throw error;
  }
}

/**
 * Update the last login timestamp for a user
 * @param userId The user ID to update
 * @returns True if successful, false otherwise
 */
export async function updateLastLogin(userId: string): Promise<boolean> {
  const schema = getSchema();
  const now = Date.now();

  const sql = `
    UPDATE "${schema}"."dashboard_users"
    SET last_login_at = $1, updated_at = $2
    WHERE id = $3
  `;

  try {
    await query(sql, [now, now, userId]);
    return true;
  } catch (error) {
    console.error('[Auth DB] Error updating last login:', error);
    return false;
  }
}

/**
 * Update a user's password
 * @param userId The user ID to update
 * @param newPassword The new plain text password to be hashed
 * @returns True if successful, false otherwise
 */
export async function updatePassword(userId: string, newPassword: string): Promise<boolean> {
  const schema = getSchema();

  // Hash the new password with bcrypt (10 rounds)
  const passwordHash = await bcrypt.hash(newPassword, 10);
  const now = Date.now();

  const sql = `
    UPDATE "${schema}"."dashboard_users"
    SET password_hash = $1, updated_at = $2
    WHERE id = $3
  `;

  try {
    await query(sql, [passwordHash, now, userId]);
    return true;
  } catch (error) {
    console.error('[Auth DB] Error updating password:', error);
    return false;
  }
}

/**
 * Verify a password against a hash
 * @param plainPassword The plain text password to verify
 * @param passwordHash The bcrypt hash to compare against
 * @returns True if password matches, false otherwise
 */
export async function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plainPassword, passwordHash);
  } catch (error) {
    console.error('[Auth DB] Error verifying password:', error);
    return false;
  }
}

/**
 * Deactivate a user (soft delete)
 * @param userId The user ID to deactivate
 * @returns True if successful, false otherwise
 */
export async function deactivateUser(userId: string): Promise<boolean> {
  const schema = getSchema();
  const now = Date.now();

  const sql = `
    UPDATE "${schema}"."dashboard_users"
    SET active = false, updated_at = $1
    WHERE id = $2
  `;

  try {
    await query(sql, [now, userId]);
    return true;
  } catch (error) {
    console.error('[Auth DB] Error deactivating user:', error);
    return false;
  }
}

/**
 * Reactivate a user
 * @param userId The user ID to reactivate
 * @returns True if successful, false otherwise
 */
export async function reactivateUser(userId: string): Promise<boolean> {
  const schema = getSchema();
  const now = Date.now();

  const sql = `
    UPDATE "${schema}"."dashboard_users"
    SET active = true, updated_at = $1
    WHERE id = $2
  `;

  try {
    await query(sql, [now, userId]);
    return true;
  } catch (error) {
    console.error('[Auth DB] Error reactivating user:', error);
    return false;
  }
}

/**
 * Update user profile information
 * @param userId The user ID to update
 * @param name New display name
 * @param role New role (optional)
 * @returns True if successful, false otherwise
 */
export async function updateUserProfile(
  userId: string,
  name: string,
  role?: string
): Promise<boolean> {
  const schema = getSchema();
  const now = Date.now();

  let sql: string;
  let params: any[];

  if (role) {
    sql = `
      UPDATE "${schema}"."dashboard_users"
      SET name = $1, role = $2, updated_at = $3
      WHERE id = $4
    `;
    params = [name, role, now, userId];
  } else {
    sql = `
      UPDATE "${schema}"."dashboard_users"
      SET name = $1, updated_at = $2
      WHERE id = $3
    `;
    params = [name, now, userId];
  }

  try {
    await query(sql, params);
    return true;
  } catch (error) {
    console.error('[Auth DB] Error updating user profile:', error);
    return false;
  }
}

/**
 * List all active users (admin function)
 * @returns Array of users without password hashes
 */
export async function listActiveUsers(): Promise<PublicUser[]> {
  const schema = getSchema();
  const sql = `
    SELECT id, email, name, role, active,
           created_at, updated_at, last_login_at
    FROM "${schema}"."dashboard_users"
    WHERE active = true
    ORDER BY created_at DESC
  `;

  try {
    const users = await query<PublicUser>(sql);
    return users;
  } catch (error) {
    console.error('[Auth DB] Error listing users:', error);
    return [];
  }
}

/**
 * Check if the dashboard_users table is empty (for initial setup)
 * @returns True if no users exist, false otherwise
 */
export async function isDatabaseEmpty(): Promise<boolean> {
  const schema = getSchema();
  const sql = `
    SELECT COUNT(*) as count
    FROM "${schema}"."dashboard_users"
  `;

  try {
    const result = await queryOne<{ count: string }>(sql);
    return result ? parseInt(result.count) === 0 : true;
  } catch (error) {
    // Table might not exist yet
    console.error('[Auth DB] Error checking if database is empty:', error);
    return true;
  }
}