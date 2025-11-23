// Runtime configuration helper
// Follows Next.js recommended pattern: Server Components pass config to client via Context

// Re-export types and hooks from Context
export type { RuntimeConfig } from './RuntimeConfigContext';
export { useRuntimeConfig } from './RuntimeConfigContext';

/**
 * Server-side only: Read environment variables at runtime.
 *
 * This function should only be called in Server Components or API routes.
 * It reads from process.env at request time (not build time).
 *
 * In production, throws an error if required environment variables are missing.
 * In development, falls back to localhost defaults.
 *
 * @throws {Error} In production if NEXT_PUBLIC_API_URL is not set or invalid
 * @returns {RuntimeConfig} Validated runtime configuration
 */
export function getServerRuntimeConfig() {
  const isDevelopment = process.env.NODE_ENV === 'development';
  const isProduction = process.env.NODE_ENV === 'production';

  let apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const apiKey = process.env.NEXT_PUBLIC_API_KEY || '';

  // In production, fail loudly if API URL not configured
  if (isProduction && !apiUrl) {
    throw new Error(
      '❌ FATAL: NEXT_PUBLIC_API_URL environment variable is required in production.\n' +
      'Please set it to your OpenMemory backend API URL (e.g., https://api.example.com)'
    );
  }

  // In development, default to localhost
  if (isDevelopment && !apiUrl) {
    console.log('ℹ️  Using default API URL for development: http://localhost:8080');
    apiUrl = 'http://localhost:8080';
  }

  // Validate URL format
  if (apiUrl) {
    try {
      new URL(apiUrl);
    } catch (error) {
      const message = `❌ FATAL: Invalid NEXT_PUBLIC_API_URL format: "${apiUrl}"`;
      if (isProduction) {
        throw new Error(message + '\nMust be a valid URL (e.g., https://api.example.com)');
      } else {
        console.error(message + '\nFalling back to http://localhost:8080');
        apiUrl = 'http://localhost:8080';
      }
    }
  }

  // Sanitize API key - only allow base64 characters
  const sanitizedKey = apiKey.replace(/[^A-Za-z0-9+/=]/g, '');
  if (sanitizedKey !== apiKey && apiKey) {
    console.warn('⚠️  WARNING: API key contained invalid characters, sanitized');
  }

  // Production warnings for missing API key
  if (isProduction && !sanitizedKey) {
    console.warn('⚠️  WARNING: Production environment without API key!');
    console.warn('   Set NEXT_PUBLIC_API_KEY environment variable for authentication.');
  }

  return {
    NEXT_PUBLIC_API_URL: apiUrl!,
    NEXT_PUBLIC_API_KEY: sanitizedKey,
  };
}

// Deprecated functions removed. Use useRuntimeConfig() hook instead.
