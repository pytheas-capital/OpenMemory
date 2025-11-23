#!/usr/bin/env node

/**
 * Test script for database operations
 * Run with: npx tsx scripts/test-db.ts
 */

import { getPool, getSchema, closePool } from '../lib/db';
import {
  getUserByEmail,
  createUser,
  verifyPassword,
  updateLastLogin,
  isDatabaseEmpty
} from '../lib/auth-db';

async function testDatabaseConnection() {
  console.log('Testing database connection...');

  try {
    const pool = getPool();
    const result = await pool.query('SELECT 1 as test');
    console.log('✅ Database connection successful:', result.rows[0]);

    const schema = getSchema();
    console.log('✅ Using schema:', schema);

    // Check if dashboard_users table exists
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = $1 AND table_name = 'dashboard_users'
      )
    `, [schema]);

    console.log('✅ Dashboard users table exists:', tableCheck.rows[0].exists);

    // Check if database is empty
    const isEmpty = await isDatabaseEmpty();
    console.log('✅ Database is empty:', isEmpty);

    if (isEmpty) {
      console.log('\nCreating test user...');

      // Create a test user
      const testUser = await createUser(
        'test@example.com',
        'Test User',
        'testpassword123',
        'admin'
      );

      if (testUser) {
        console.log('✅ Test user created:', {
          id: testUser.id,
          email: testUser.email,
          name: testUser.name,
          role: testUser.role
        });

        // Test password verification
        const dbUser = await getUserByEmail('test@example.com');
        if (dbUser) {
          const isValid = await verifyPassword('testpassword123', dbUser.password_hash);
          console.log('✅ Password verification:', isValid ? 'PASS' : 'FAIL');

          // Update last login
          const updated = await updateLastLogin(dbUser.id);
          console.log('✅ Last login updated:', updated);
        }
      }
    } else {
      console.log('\n⚠️  Database already has users, skipping test user creation');

      // Try to get existing user
      const existingUser = await getUserByEmail('test@example.com');
      if (existingUser) {
        console.log('✅ Found existing test user:', existingUser.email);
      }
    }

  } catch (error) {
    console.error('❌ Database test failed:', error);
  } finally {
    await closePool();
    console.log('\n✅ Database connection closed');
  }
}

// Run the test
testDatabaseConnection().catch(console.error);