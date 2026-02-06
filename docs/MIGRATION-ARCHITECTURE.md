# Database Migration Architecture - Clean Implementation

## Overview

The database schema management has been refactored to follow a cleaner architecture where **all table definitions are centralized in the migration system**. This eliminates the previous inconsistency where core tables were created in `db.ts` while others were in migrations.

## Architecture Principles

### Before (Inconsistent)
- ❌ Core tables (memories, vectors, waypoints, etc.) created in `backend/src/core/db.ts`
- ❌ New features (multi-user, dashboard_users) created via migrations
- ❌ Two sources of truth for schema definitions
- ❌ Migration system not hooked into server startup

### After (Clean)
- ✅ **Single source of truth**: All tables defined in migration system
- ✅ **Migrations run automatically** on server startup
- ✅ **Proper initialization order**: Migrations → Background processes → Server start
- ✅ **Version-controlled schema**: Clear progression from v1.0.0 → v1.2.0 → v1.3.0

## Migration Versions

### v1.0.0 - Initial Schema (Core Tables)
**Purpose**: Create all core application tables

**SQLite Tables:**
- `memories` - Memory storage with sector classification
- `vectors` - Sector-specific embeddings
- `waypoints` - Graph connections between memories
- `embed_logs` - Embedding generation tracking
- `temporal_facts` - Temporal knowledge graph facts
- `temporal_edges` - Temporal knowledge graph edges

**PostgreSQL Tables:**
- Same as SQLite, using configurable schema and table names via `{m}`, `{v}`, `{w}`, `{l}` placeholders

**Indexes:** Primary sector, segment, simhash, timestamps, temporal lookups

### v1.2.0 - Multi-User Tenant Support
**Purpose**: Add user isolation and stats tracking

**Changes:**
- Add `user_id` column to memories, vectors, waypoints
- Recreate waypoints table with composite primary key `(src_id, user_id)`
- Create `users` table for user metadata
- Create `stats` table for analytics
- Add user-related indexes

### v1.3.0 - Dashboard Authentication System
**Purpose**: JWT authentication for dashboard

**Changes:**
- Create `dashboard_users` table with email/password authentication
- Support role-based access (admin, user)
- Track login activity with `last_login_at`
- Active/inactive user status

## File Changes

### backend/src/core/migrate.ts
**Added:**
- Migration v1.0.0 with all core table definitions
- `{l}` placeholder for embed_logs table
- `{s}` placeholder for stats table
- `migrations_completed()` flag for initialization tracking

**Enhanced:**
- Complete placeholder replacement system
- Stats table in PostgreSQL migrations (was missing)

### backend/src/core/db.ts
**Removed:**
- All `CREATE TABLE IF NOT EXISTS` statements (lines 174-215 for PostgreSQL, 448-521 for SQLite)
- All `CREATE INDEX IF NOT EXISTS` statements

**Kept:**
- Schema creation logic (PostgreSQL)
- PRAGMA settings (SQLite)
- Connection verification
- Comments explaining migration system handles tables

### backend/src/server/index.ts
**Added:**
- Import `run_migrations` from migrate.ts
- `initialize()` async function that orchestrates startup

**Moved into initialize():**
- Migration execution (runs first)
- Decay process setup (after migrations)
- Reflection processes (after migrations)
- Server listen (after all initialization)

**Benefit:** Ensures migrations complete before any database operations

## Initialization Sequence

```
1. Server starts
2. Module imports (db.ts, routes, etc.)
3. db.ts.init() runs:
   - Creates database/schema if needed (PostgreSQL)
   - Sets PRAGMA settings (SQLite)
   - Verifies connection
   - Sets ready=true
4. initialize() function called:
   a. Run migrations (create/update tables)
   b. Start decay processes
   c. Start reflection processes
   d. Start HTTP server
5. Server accepts requests
```

## Migration Execution

### On Fresh Install
```bash
[MIGRATE] Checking for pending migrations...
[MIGRATE] Current database version: none
[MIGRATE] Running migration: 1.0.0 - Initial schema - core tables
[MIGRATE] Migration 1.0.0 completed successfully
[MIGRATE] Running migration: 1.2.0 - Multi-user tenant support
[MIGRATE] Migration 1.2.0 completed successfully
[MIGRATE] Running migration: 1.3.0 - Dashboard authentication system
[MIGRATE] Migration 1.3.0 completed successfully
[MIGRATE] All migrations completed
```

### On Existing Database
```bash
[MIGRATE] Checking for pending migrations...
[MIGRATE] Current database version: 1.2.0
[MIGRATE] Running migration: 1.3.0 - Dashboard authentication system
[MIGRATE] Migration 1.3.0 completed successfully
[MIGRATE] All migrations completed
```

### Migration Already Applied
```bash
[MIGRATE] Checking for pending migrations...
[MIGRATE] Current database version: 1.3.0
[MIGRATE] All migrations completed
```

## Benefits

### 1. Single Source of Truth
- All schema definitions in one place (`backend/src/core/migrate.ts`)
- Easy to review complete database schema
- Clear version history

### 2. Predictable Execution
- Migrations always run before server starts
- No race conditions between table creation and queries
- Background processes wait for schema to be ready

### 3. Easy to Extend
```typescript
// Adding a new table is straightforward:
{
    version: "1.4.0",
    desc: "Add feature X",
    sqlite: [
        `CREATE TABLE IF NOT EXISTS feature_x (...)`,
        `CREATE INDEX IF NOT EXISTS idx_feature_x ON feature_x(...)`,
    ],
    postgres: [
        `CREATE TABLE IF NOT EXISTS {schema}."feature_x" (...)`,
        `CREATE INDEX IF NOT EXISTS idx_feature_x ON {schema}."feature_x"(...)`,
    ],
}
```

### 4. Safe for Existing Deployments
- Uses `CREATE TABLE IF NOT EXISTS` - safe to run multiple times
- Version tracking prevents re-running completed migrations
- Automatic detection of already-applied migrations

## Testing

### TypeScript Compilation
```bash
cd backend
npx tsc --noEmit
# Result: ✅ No errors
```

### Fresh Database Test
```bash
# Remove existing database
rm -rf data/openmemory.sqlite

# Start backend
npm run dev

# Verify tables created
sqlite3 data/openmemory.sqlite "SELECT name FROM sqlite_master WHERE type='table';"
# Expected: memories, vectors, waypoints, embed_logs, temporal_facts, temporal_edges, users, stats, dashboard_users, schema_version
```

### PostgreSQL Test
```bash
# Start backend with PostgreSQL
OM_METADATA_BACKEND=postgres npm run dev

# Check migration logs
# Should see: v1.0.0, v1.2.0, v1.3.0 all complete
```

## Migration System Features

### Automatic Skip Detection
Migrations check if changes are already applied:
- v1.2.0: Checks for `user_id` column existence
- v1.3.0: Checks for `dashboard_users` table existence

### Error Handling
- Ignores "already exists" and "duplicate" errors
- Logs all other errors and stops migration
- Server continues with warning if migration fails

### Placeholder Replacement (PostgreSQL)
- `{m}` → Schema + memories table name (configurable via `OM_PG_TABLE`)
- `{v}` → Schema + vectors table name (configurable via `OM_VECTOR_TABLE`)
- `{w}` → Schema + waypoints table
- `{l}` → Schema + embed_logs table
- `{u}` → Schema + users table
- `{s}` → Schema + stats table
- `{schema}` → Schema name only (for dashboard_users)

## Troubleshooting

### Tables Not Created
**Symptom:** Database queries fail with "table does not exist"

**Solution:**
```bash
# Check migration logs
npm run dev 2>&1 | grep MIGRATE

# Manually run migrations
cd backend
node -e "require('./dist/core/migrate.js').run_migrations()"
```

### Migration Version Mismatch
**Symptom:** Migration v1.0.0 trying to run on existing database

**Solution:**
```bash
# Set current version manually (PostgreSQL)
psql -c "INSERT INTO public.schema_version VALUES ('1.2.0', $(date +%s)000) ON CONFLICT DO NOTHING;"

# Set current version manually (SQLite)
sqlite3 data/openmemory.sqlite "INSERT OR IGNORE INTO schema_version VALUES ('1.2.0', $(date +%s)000);"
```

## Future Enhancements

### Planned
- [ ] Migration rollback support
- [ ] Schema diff tool for development
- [ ] Migration dry-run mode
- [ ] Automated migration tests in CI/CD

### Not Planned
- ❌ ORM (migrations keep raw SQL for simplicity and control)
- ❌ Database drivers beyond pg/sqlite3 (focus on these two)

## Related Files

- `backend/src/core/migrate.ts` - Migration system implementation
- `backend/src/core/db.ts` - Database connection and query interface
- `backend/src/server/index.ts` - Server initialization and startup
- `backend/check-migration.js` - Diagnostic tool for migration status
- `docs/SECURITY-FIXES-2025-11-23.md` - Security fixes including migration v1.3.0

## Conclusion

The clean migration architecture ensures:
✅ All tables defined in migrations
✅ Migrations run automatically on startup
✅ Proper initialization order
✅ Single source of truth for schema
✅ Easy to extend and maintain

This refactoring eliminates the original inconsistency and provides a solid foundation for future schema changes.
