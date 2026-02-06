import { Pool } from 'pg';

// Create a singleton pool instance for database connections
let pool: Pool | null = null;

/**
 * Get the PostgreSQL connection pool
 * Uses environment variables for configuration
 */
export function getPool(): Pool {
  if (!pool) {
    const ssl =
      process.env.OM_PG_SSL === 'require'
        ? { rejectUnauthorized: false }
        : process.env.OM_PG_SSL === 'disable'
          ? false
          : undefined;

    const schema = process.env.OM_PG_SCHEMA || 'public';

    pool = new Pool({
      host: process.env.OM_PG_HOST || 'localhost',
      port: process.env.OM_PG_PORT ? parseInt(process.env.OM_PG_PORT) : 5432,
      database: process.env.OM_PG_DB || 'openmemory',
      user: process.env.OM_PG_USER || 'postgres',
      password: process.env.OM_PG_PASSWORD,
      ssl,
      max: 10, // Maximum number of clients in the pool
      idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
      connectionTimeoutMillis: 2000, // Return an error after 2 seconds if connection could not be established
      // Set search_path to use the correct schema for BetterAuth tables
      options: `-c search_path=${schema}`,
    });

    // Add error handler for the pool
    pool.on('error', (err) => {
      console.error('[Dashboard DB] Unexpected error on idle client', err);
    });
  }

  return pool;
}

/**
 * Get the schema name from environment variable
 */
export function getSchema(): string {
  return process.env.OM_PG_SCHEMA || 'public';
}

/**
 * Close the database pool (for cleanup)
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

/**
 * Execute a query with parameterized values
 * @param sql The SQL query with $1, $2, etc. for parameters
 * @param params Array of parameter values
 * @returns Query result rows
 */
export async function query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const client = getPool();
  try {
    const result = await client.query(sql, params);
    return result.rows;
  } catch (error) {
    // Only log SQL details in development
    const isDevelopment = process.env.NODE_ENV === 'development';

    console.error('[Dashboard DB] Query error:', {
      error: (error as Error).message,
      ...(isDevelopment && {
        sql: sql.substring(0, 200),
        paramCount: params.length,
      }),
    });
    throw error;
  }
}

/**
 * Execute a query and return the first row
 * @param sql The SQL query with $1, $2, etc. for parameters
 * @param params Array of parameter values
 * @returns First row or null
 */
export async function queryOne<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] || null;
}

/**
 * Execute a query within a transaction
 * @param callback Function to execute within the transaction
 * @returns Result of the callback function
 */
export async function transaction<T>(
  callback: (client: any) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}