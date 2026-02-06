import { env } from "./cfg";
import sqlite3 from "sqlite3";
import { Pool } from "pg";

const is_pg = env.metadata_backend === "postgres";

const log = (msg: string) => console.log(`[MIGRATE] ${msg}`);

// Global flag to track migration completion
let _migrations_completed = false;
export function migrations_completed(): boolean {
    return _migrations_completed;
}

interface Migration {
    version: string;
    desc: string;
    sqlite: string[];
    postgres: string[];
}

const migrations: Migration[] = [
    {
        version: "1.0.0",
        desc: "Initial schema - core tables",
        sqlite: [
            // memories table (without user_id - added in v1.2.0)
            `CREATE TABLE IF NOT EXISTS memories (
                id TEXT PRIMARY KEY,
                segment INTEGER DEFAULT 0,
                content TEXT NOT NULL,
                simhash TEXT,
                primary_sector TEXT NOT NULL,
                tags TEXT,
                meta TEXT,
                created_at INTEGER,
                updated_at INTEGER,
                last_seen_at INTEGER,
                salience REAL,
                decay_lambda REAL,
                version INTEGER DEFAULT 1,
                mean_dim INTEGER,
                mean_vec BLOB,
                compressed_vec BLOB,
                feedback_score REAL DEFAULT 0
            )`,
            // vectors table (without user_id - added in v1.2.0)
            `CREATE TABLE IF NOT EXISTS vectors (
                id TEXT,
                sector TEXT,
                v BLOB,
                dim INTEGER NOT NULL,
                PRIMARY KEY(id, sector)
            )`,
            // waypoints table (without user_id - v1.2.0 recreates with user_id)
            `CREATE TABLE IF NOT EXISTS waypoints (
                src_id TEXT PRIMARY KEY,
                dst_id TEXT NOT NULL,
                weight REAL NOT NULL,
                created_at INTEGER,
                updated_at INTEGER
            )`,
            // embed_logs table
            `CREATE TABLE IF NOT EXISTS embed_logs (
                id TEXT PRIMARY KEY,
                model TEXT,
                status TEXT,
                ts INTEGER,
                err TEXT
            )`,
            // temporal_facts table (temporal knowledge graph)
            `CREATE TABLE IF NOT EXISTS temporal_facts (
                id TEXT PRIMARY KEY,
                subject TEXT NOT NULL,
                predicate TEXT NOT NULL,
                object TEXT NOT NULL,
                valid_from INTEGER NOT NULL,
                valid_to INTEGER,
                confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
                last_updated INTEGER NOT NULL,
                metadata TEXT,
                UNIQUE(subject, predicate, object, valid_from)
            )`,
            // temporal_edges table (temporal knowledge graph)
            `CREATE TABLE IF NOT EXISTS temporal_edges (
                id TEXT PRIMARY KEY,
                source_id TEXT NOT NULL,
                target_id TEXT NOT NULL,
                relation_type TEXT NOT NULL,
                valid_from INTEGER NOT NULL,
                valid_to INTEGER,
                weight REAL NOT NULL,
                metadata TEXT,
                FOREIGN KEY(source_id) REFERENCES temporal_facts(id),
                FOREIGN KEY(target_id) REFERENCES temporal_facts(id)
            )`,
            // Indexes for memories
            `CREATE INDEX IF NOT EXISTS idx_memories_sector ON memories(primary_sector)`,
            `CREATE INDEX IF NOT EXISTS idx_memories_segment ON memories(segment)`,
            `CREATE INDEX IF NOT EXISTS idx_memories_simhash ON memories(simhash)`,
            `CREATE INDEX IF NOT EXISTS idx_memories_ts ON memories(last_seen_at)`,
            // Indexes for waypoints
            `CREATE INDEX IF NOT EXISTS idx_waypoints_src ON waypoints(src_id)`,
            `CREATE INDEX IF NOT EXISTS idx_waypoints_dst ON waypoints(dst_id)`,
            // Indexes for temporal tables
            `CREATE INDEX IF NOT EXISTS idx_temporal_subject ON temporal_facts(subject)`,
            `CREATE INDEX IF NOT EXISTS idx_temporal_predicate ON temporal_facts(predicate)`,
            `CREATE INDEX IF NOT EXISTS idx_temporal_validity ON temporal_facts(valid_from, valid_to)`,
            `CREATE INDEX IF NOT EXISTS idx_temporal_composite ON temporal_facts(subject, predicate, valid_from, valid_to)`,
            `CREATE INDEX IF NOT EXISTS idx_edges_source ON temporal_edges(source_id)`,
            `CREATE INDEX IF NOT EXISTS idx_edges_target ON temporal_edges(target_id)`,
            `CREATE INDEX IF NOT EXISTS idx_edges_validity ON temporal_edges(valid_from, valid_to)`,
        ],
        postgres: [
            // memories table (without user_id - added in v1.2.0)
            `CREATE TABLE IF NOT EXISTS {m} (
                id UUID PRIMARY KEY,
                segment INTEGER DEFAULT 0,
                content TEXT NOT NULL,
                simhash TEXT,
                primary_sector TEXT NOT NULL,
                tags TEXT,
                meta TEXT,
                created_at BIGINT,
                updated_at BIGINT,
                last_seen_at BIGINT,
                salience DOUBLE PRECISION,
                decay_lambda DOUBLE PRECISION,
                version INTEGER DEFAULT 1,
                mean_dim INTEGER,
                mean_vec BYTEA,
                compressed_vec BYTEA,
                feedback_score DOUBLE PRECISION DEFAULT 0
            )`,
            // vectors table (without user_id - added in v1.2.0)
            `CREATE TABLE IF NOT EXISTS {v} (
                id UUID,
                sector TEXT,
                v BYTEA,
                dim INTEGER NOT NULL,
                PRIMARY KEY(id, sector)
            )`,
            // waypoints table (without user_id - v1.2.0 recreates with user_id in primary key)
            `CREATE TABLE IF NOT EXISTS {w} (
                src_id TEXT PRIMARY KEY,
                dst_id TEXT NOT NULL,
                weight DOUBLE PRECISION NOT NULL,
                created_at BIGINT,
                updated_at BIGINT
            )`,
            // embed_logs table
            `CREATE TABLE IF NOT EXISTS {l} (
                id TEXT PRIMARY KEY,
                model TEXT,
                status TEXT,
                ts BIGINT,
                err TEXT
            )`,
            // Indexes for memories
            `CREATE INDEX IF NOT EXISTS openmemory_memories_sector_idx ON {m}(primary_sector)`,
            `CREATE INDEX IF NOT EXISTS openmemory_memories_segment_idx ON {m}(segment)`,
            `CREATE INDEX IF NOT EXISTS openmemory_memories_simhash_idx ON {m}(simhash)`,
        ],
    },
    {
        version: "1.2.0",
        desc: "Multi-user tenant support",
        sqlite: [
            `ALTER TABLE memories ADD COLUMN user_id TEXT`,
            `CREATE INDEX IF NOT EXISTS idx_memories_user ON memories(user_id)`,
            `ALTER TABLE vectors ADD COLUMN user_id TEXT`,
            `CREATE INDEX IF NOT EXISTS idx_vectors_user ON vectors(user_id)`,
            `CREATE TABLE IF NOT EXISTS waypoints_new (
        src_id TEXT, dst_id TEXT NOT NULL, user_id TEXT,
        weight REAL NOT NULL, created_at INTEGER, updated_at INTEGER,
        PRIMARY KEY(src_id, user_id)
      )`,
            `INSERT INTO waypoints_new SELECT src_id, dst_id, NULL, weight, created_at, updated_at FROM waypoints`,
            `DROP TABLE waypoints`,
            `ALTER TABLE waypoints_new RENAME TO waypoints`,
            `CREATE INDEX IF NOT EXISTS idx_waypoints_src ON waypoints(src_id)`,
            `CREATE INDEX IF NOT EXISTS idx_waypoints_dst ON waypoints(dst_id)`,
            `CREATE INDEX IF NOT EXISTS idx_waypoints_user ON waypoints(user_id)`,
            `CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY, summary TEXT,
        reflection_count INTEGER DEFAULT 0,
        created_at INTEGER, updated_at INTEGER
      )`,
            `CREATE TABLE IF NOT EXISTS stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL, count INTEGER DEFAULT 1, ts INTEGER NOT NULL
      )`,
            `CREATE INDEX IF NOT EXISTS idx_stats_ts ON stats(ts)`,
            `CREATE INDEX IF NOT EXISTS idx_stats_type ON stats(type)`,
        ],
        postgres: [
            `ALTER TABLE {m} ADD COLUMN IF NOT EXISTS user_id TEXT`,
            `CREATE INDEX IF NOT EXISTS openmemory_memories_user_idx ON {m}(user_id)`,
            `ALTER TABLE {v} ADD COLUMN IF NOT EXISTS user_id TEXT`,
            `CREATE INDEX IF NOT EXISTS openmemory_vectors_user_idx ON {v}(user_id)`,
            `ALTER TABLE {w} ADD COLUMN IF NOT EXISTS user_id TEXT`,
            `ALTER TABLE {w} DROP CONSTRAINT IF EXISTS waypoints_pkey`,
            `ALTER TABLE {w} ADD PRIMARY KEY (src_id, user_id)`,
            `CREATE INDEX IF NOT EXISTS openmemory_waypoints_user_idx ON {w}(user_id)`,
            `CREATE TABLE IF NOT EXISTS {u} (
        user_id TEXT PRIMARY KEY, summary TEXT,
        reflection_count INTEGER DEFAULT 0,
        created_at BIGINT, updated_at BIGINT
      )`,
            `CREATE TABLE IF NOT EXISTS {s} (
        id SERIAL PRIMARY KEY,
        type TEXT NOT NULL,
        count INTEGER DEFAULT 1,
        ts BIGINT NOT NULL
      )`,
            `CREATE INDEX IF NOT EXISTS stats_ts_idx ON {s}(ts)`,
            `CREATE INDEX IF NOT EXISTS stats_type_idx ON {s}(type)`,
        ],
    },
    {
        version: "1.3.0",
        desc: "Dashboard authentication system",
        sqlite: [
            `CREATE TABLE IF NOT EXISTS dashboard_users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                name TEXT,
                password_hash TEXT NOT NULL,
                role TEXT DEFAULT 'user',
                active INTEGER DEFAULT 1,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                last_login_at INTEGER
            )`,
            `CREATE INDEX IF NOT EXISTS idx_dashboard_users_email ON dashboard_users(email)`,
            `CREATE INDEX IF NOT EXISTS idx_dashboard_users_active ON dashboard_users(active)`,
        ],
        postgres: [
            `CREATE TABLE IF NOT EXISTS {schema}."dashboard_users" (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                email VARCHAR(255) UNIQUE NOT NULL,
                name VARCHAR(255),
                password_hash TEXT NOT NULL,
                role VARCHAR(50) DEFAULT 'user',
                active BOOLEAN DEFAULT true,
                created_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL,
                last_login_at BIGINT
            )`,
            `CREATE INDEX IF NOT EXISTS idx_dashboard_users_email ON {schema}."dashboard_users"(email)`,
            `CREATE INDEX IF NOT EXISTS idx_dashboard_users_active ON {schema}."dashboard_users"(active)`,
        ],
    },
    {
        version: "1.4.0",
        desc: "BetterAuth session management tables",
        sqlite: [
            // Verify dashboard_users table exists before proceeding
            `SELECT CASE WHEN NOT EXISTS (
                SELECT 1 FROM sqlite_master WHERE type='table' AND name='dashboard_users'
            ) THEN RAISE(ABORT, 'dashboard_users table must exist before v1.4.0 migration. Please run v1.3.0 migration first.')
            END`,
            `ALTER TABLE dashboard_users ADD COLUMN email_verified INTEGER DEFAULT 0`,
            `ALTER TABLE dashboard_users ADD COLUMN avatar_url TEXT`,
            `CREATE TABLE IF NOT EXISTS user_sessions (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                expires_at INTEGER NOT NULL,
                token TEXT NOT NULL UNIQUE,
                ip_address TEXT,
                user_agent TEXT,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                FOREIGN KEY(user_id) REFERENCES dashboard_users(id) ON DELETE CASCADE
            )`,
            `CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id)`,
            `CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(token)`,
            `CREATE TABLE IF NOT EXISTS user_accounts (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                account_id TEXT NOT NULL,
                provider_id TEXT NOT NULL,
                access_token TEXT,
                refresh_token TEXT,
                access_token_expires_at INTEGER,
                refresh_token_expires_at INTEGER,
                id_token TEXT,
                scope TEXT,
                password TEXT,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                FOREIGN KEY(user_id) REFERENCES dashboard_users(id) ON DELETE CASCADE,
                UNIQUE(provider_id, account_id)
            )`,
            `CREATE INDEX IF NOT EXISTS idx_user_accounts_user_id ON user_accounts(user_id)`,
            `CREATE TABLE IF NOT EXISTS verification_tokens (
                id TEXT PRIMARY KEY,
                identifier TEXT NOT NULL,
                value TEXT NOT NULL UNIQUE,
                expires_at INTEGER NOT NULL,
                created_at INTEGER,
                updated_at INTEGER
            )`,
            `CREATE INDEX IF NOT EXISTS idx_verification_tokens_identifier ON verification_tokens(identifier)`,
            `CREATE INDEX IF NOT EXISTS idx_verification_tokens_value ON verification_tokens(value)`,
        ],
        postgres: [
            // Verify dashboard_users table exists before proceeding
            // Query the table directly and catch exception if it doesn't exist
            `DO $$
            BEGIN
                PERFORM 1 FROM {schema}."dashboard_users" LIMIT 1;
            EXCEPTION
                WHEN undefined_table THEN
                    RAISE EXCEPTION 'dashboard_users table must exist before v1.4.0 migration. Please run v1.3.0 migration first.';
            END $$`,
            `ALTER TABLE {schema}."dashboard_users" ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT false`,
            `ALTER TABLE {schema}."dashboard_users" ADD COLUMN IF NOT EXISTS avatar_url TEXT`,
            `CREATE TABLE IF NOT EXISTS {schema}."user_sessions" (
                id TEXT PRIMARY KEY,
                user_id UUID NOT NULL,
                expires_at BIGINT NOT NULL,
                token TEXT NOT NULL UNIQUE,
                ip_address TEXT,
                user_agent TEXT,
                created_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES {schema}."dashboard_users"(id) ON DELETE CASCADE
            )`,
            `CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON {schema}."user_sessions"(user_id)`,
            `CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON {schema}."user_sessions"(token)`,
            `CREATE TABLE IF NOT EXISTS {schema}."user_accounts" (
                id TEXT PRIMARY KEY,
                user_id UUID NOT NULL,
                account_id TEXT NOT NULL,
                provider_id TEXT NOT NULL,
                access_token TEXT,
                refresh_token TEXT,
                access_token_expires_at BIGINT,
                refresh_token_expires_at BIGINT,
                id_token TEXT,
                scope TEXT,
                password TEXT,
                created_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES {schema}."dashboard_users"(id) ON DELETE CASCADE,
                UNIQUE(provider_id, account_id)
            )`,
            `CREATE INDEX IF NOT EXISTS idx_user_accounts_user_id ON {schema}."user_accounts"(user_id)`,
            `CREATE TABLE IF NOT EXISTS {schema}."verification_tokens" (
                id TEXT PRIMARY KEY,
                identifier TEXT NOT NULL,
                value TEXT NOT NULL UNIQUE,
                expires_at BIGINT NOT NULL,
                created_at BIGINT,
                updated_at BIGINT
            )`,
            `CREATE INDEX IF NOT EXISTS idx_verification_tokens_identifier ON {schema}."verification_tokens"(identifier)`,
            `CREATE INDEX IF NOT EXISTS idx_verification_tokens_value ON {schema}."verification_tokens"(value)`,
        ],
    },
];

async function get_db_version_sqlite(
    db: sqlite3.Database,
): Promise<string | null> {
    return new Promise((ok, no) => {
        db.get(
            `SELECT name FROM sqlite_master WHERE type='table' AND name='schema_version'`,
            (err, row: any) => {
                if (err) return no(err);
                if (!row) return ok(null);
                db.get(
                    `SELECT version FROM schema_version ORDER BY applied_at DESC LIMIT 1`,
                    (e, v: any) => {
                        if (e) return no(e);
                        ok(v?.version || null);
                    },
                );
            },
        );
    });
}

async function set_db_version_sqlite(
    db: sqlite3.Database,
    version: string,
): Promise<void> {
    return new Promise((ok, no) => {
        db.run(
            `CREATE TABLE IF NOT EXISTS schema_version (
        version TEXT PRIMARY KEY, applied_at INTEGER
      )`,
            (err) => {
                if (err) return no(err);
                db.run(
                    `INSERT OR REPLACE INTO schema_version VALUES (?, ?)`,
                    [version, Date.now()],
                    (e) => {
                        if (e) return no(e);
                        ok();
                    },
                );
            },
        );
    });
}

async function check_column_exists_sqlite(
    db: sqlite3.Database,
    table: string,
    column: string,
): Promise<boolean> {
    return new Promise((ok, no) => {
        db.all(`PRAGMA table_info(${table})`, (err, rows: any[]) => {
            if (err) return no(err);
            ok(rows.some((r) => r.name === column));
        });
    });
}

async function run_sqlite_migration(
    db: sqlite3.Database,
    m: Migration,
): Promise<void> {
    log(`Running migration: ${m.version} - ${m.desc}`);

    // Check if migration already applied based on version
    if (m.version === "1.2.0") {
        const has_user_id = await check_column_exists_sqlite(
            db,
            "memories",
            "user_id",
        );
        if (has_user_id) {
            log(
                `Migration ${m.version} already applied (user_id exists), skipping`,
            );
            await set_db_version_sqlite(db, m.version);
            return;
        }
    } else if (m.version === "1.3.0") {
        // Check if dashboard_users table exists
        const tableExists = await new Promise<boolean>((ok, no) => {
            db.get(
                `SELECT name FROM sqlite_master WHERE type='table' AND name='dashboard_users'`,
                (err, row: any) => {
                    if (err) return no(err);
                    ok(!!row);
                },
            );
        });
        if (tableExists) {
            log(
                `Migration ${m.version} already applied (dashboard_users exists), skipping`,
            );
            await set_db_version_sqlite(db, m.version);
            return;
        }
    } else if (m.version === "1.4.0") {
        // Check if user_sessions table exists (BetterAuth)
        const tableExists = await new Promise<boolean>((ok, no) => {
            db.get(
                `SELECT name FROM sqlite_master WHERE type='table' AND name='user_sessions'`,
                (err, row: any) => {
                    if (err) return no(err);
                    ok(!!row);
                },
            );
        });
        if (tableExists) {
            log(
                `Migration ${m.version} already applied (user_sessions exists), skipping`,
            );
            await set_db_version_sqlite(db, m.version);
            return;
        }
    }

    for (const sql of m.sqlite) {
        await new Promise<void>((ok, no) => {
            db.run(sql, (err) => {
                if (err && !err.message.includes("duplicate column")) {
                    log(`ERROR: ${err.message}`);
                    return no(err);
                }
                ok();
            });
        });
    }

    await set_db_version_sqlite(db, m.version);
    log(`Migration ${m.version} completed successfully`);
}

async function get_db_version_pg(pool: Pool): Promise<string | null> {
    try {
        const sc = process.env.OM_PG_SCHEMA || "public";
        const check = await pool.query(
            `SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = $1 AND table_name = 'schema_version'
      )`,
            [sc],
        );
        if (!check.rows[0].exists) return null;

        const ver = await pool.query(
            `SELECT version FROM "${sc}"."schema_version" ORDER BY applied_at DESC LIMIT 1`,
        );
        return ver.rows[0]?.version || null;
    } catch (e) {
        return null;
    }
}

async function set_db_version_pg(pool: Pool, version: string): Promise<void> {
    const sc = process.env.OM_PG_SCHEMA || "public";
    await pool.query(
        `CREATE TABLE IF NOT EXISTS "${sc}"."schema_version" (
      version TEXT PRIMARY KEY, applied_at BIGINT
    )`,
    );
    await pool.query(
        `INSERT INTO "${sc}"."schema_version" VALUES ($1, $2) 
     ON CONFLICT (version) DO UPDATE SET applied_at = EXCLUDED.applied_at`,
        [version, Date.now()],
    );
}

async function check_column_exists_pg(
    pool: Pool,
    table: string,
    column: string,
): Promise<boolean> {
    const sc = process.env.OM_PG_SCHEMA || "public";
    const tbl = table.replace(/"/g, "").split(".").pop() || table;
    const res = await pool.query(
        `SELECT EXISTS (
      SELECT FROM information_schema.columns 
      WHERE table_schema = $1 AND table_name = $2 AND column_name = $3
    )`,
        [sc, tbl, column],
    );
    return res.rows[0].exists;
}

async function run_pg_migration(pool: Pool, m: Migration): Promise<void> {
    log(`Running migration: ${m.version} - ${m.desc}`);

    const sc = process.env.OM_PG_SCHEMA || "public";

    // Check if migration already applied based on version
    if (m.version === "1.2.0") {
        const mt = process.env.OM_PG_TABLE || "openmemory_memories";
        const has_user_id = await check_column_exists_pg(pool, mt, "user_id");

        if (has_user_id) {
            log(
                `Migration ${m.version} already applied (user_id exists), skipping`,
            );
            await set_db_version_pg(pool, m.version);
            return;
        }
    } else if (m.version === "1.3.0") {
        // Check if dashboard_users table exists
        const tableExists = await pool.query(
            `SELECT EXISTS (
                SELECT FROM information_schema.tables
                WHERE table_schema = $1 AND table_name = 'dashboard_users'
            )`,
            [sc],
        );
        if (tableExists.rows[0].exists) {
            log(
                `Migration ${m.version} already applied (dashboard_users exists), skipping`,
            );
            await set_db_version_pg(pool, m.version);
            return;
        }
    } else if (m.version === "1.4.0") {
        // Check if user_sessions table exists (BetterAuth)
        const tableExists = await pool.query(
            `SELECT EXISTS (
                SELECT FROM information_schema.tables
                WHERE table_schema = $1 AND table_name = 'user_sessions'
            )`,
            [sc],
        );
        if (tableExists.rows[0].exists) {
            log(
                `Migration ${m.version} already applied (user_sessions exists), skipping`,
            );
            await set_db_version_pg(pool, m.version);
            return;
        }
    }

    const mt = process.env.OM_PG_TABLE || "openmemory_memories";
    const replacements: Record<string, string> = {
        "{m}": `"${sc}"."${mt}"`,
        "{v}": `"${sc}"."${process.env.OM_VECTOR_TABLE || "openmemory_vectors"}"`,
        "{w}": `"${sc}"."openmemory_waypoints"`,
        "{l}": `"${sc}"."openmemory_embed_logs"`,
        "{u}": `"${sc}"."openmemory_users"`,
        "{s}": `"${sc}"."openmemory_stats"`,
        "{schema}": `"${sc}"`,
    };

    for (let sql of m.postgres) {
        for (const [k, v] of Object.entries(replacements)) {
            sql = sql.replace(new RegExp(k, "g"), v);
        }

        try {
            await pool.query(sql);
        } catch (e: any) {
            if (
                !e.message.includes("already exists") &&
                !e.message.includes("duplicate")
            ) {
                log(`ERROR: ${e.message}`);
                throw e;
            }
        }
    }

    await set_db_version_pg(pool, m.version);
    log(`Migration ${m.version} completed successfully`);
}

export async function run_migrations() {
    log("Checking for pending migrations...");

    if (is_pg) {
        const ssl =
            process.env.OM_PG_SSL === "require"
                ? { rejectUnauthorized: false }
                : process.env.OM_PG_SSL === "disable"
                  ? false
                  : undefined;

        const pool = new Pool({
            host: process.env.OM_PG_HOST,
            port: process.env.OM_PG_PORT ? +process.env.OM_PG_PORT : undefined,
            database: process.env.OM_PG_DB || "openmemory",
            user: process.env.OM_PG_USER,
            password: process.env.OM_PG_PASSWORD,
            ssl,
        });

        const current = await get_db_version_pg(pool);
        log(`Current database version: ${current || "none"}`);

        for (const m of migrations) {
            if (!current || m.version > current) {
                await run_pg_migration(pool, m);
            }
        }

        await pool.end();
    } else {
        const db_path = process.env.OM_DB_PATH || "./data/openmemory.sqlite";
        const db = new sqlite3.Database(db_path);

        const current = await get_db_version_sqlite(db);
        log(`Current database version: ${current || "none"}`);

        for (const m of migrations) {
            if (!current || m.version > current) {
                await run_sqlite_migration(db, m);
            }
        }

        await new Promise<void>((ok) => db.close(() => ok()));
    }

    log("All migrations completed");
    _migrations_completed = true;
}
