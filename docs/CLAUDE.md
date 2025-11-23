# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

OpenMemory is a long-term memory system for AI applications with a cognitive architecture that organizes memories by sector (semantic, episodic, procedural, emotional, reflective). It uses Hierarchical Semantic Graph (HSG) for memory storage, automatic decay, temporal knowledge graphs, and supports multiple embedding providers.

**Key Components:**
- **Backend** (`backend/`): TypeScript server with HSG memory engine, REST API, MCP server
- **Dashboard** (`dashboard/`): Next.js web UI for memory visualization and management
- **SDK** (`sdk-js/`, `sdk-py/`): Client libraries for JavaScript and Python
- **IDE Extension** (`IDE/`): VS Code extension for AI coding assistant integration
- **Migration Tool** (`migrate/`): Standalone tool for importing from Zep, Mem0, Supermemory

## Development Commands

### Backend Development
```bash
# Development (from root)
cd backend
npm install
npm run dev              # Start dev server with tsx (hot reload)

# Production
npm run build            # Compile TypeScript to dist/
npm start                # Run compiled server

# Database migration
npm run migrate          # Run schema migrations

# Code formatting
npm run format           # Format with prettier
```

### Dashboard Development
```bash
cd dashboard
npm install
npm run dev              # Start Next.js dev server (localhost:3000)
npm run build            # Production build
npm start                # Start production server
npm run lint             # ESLint
```

### Testing
```bash
# Backend API tests (from root)
node tests/backend/api.test.js
node tests/backend/decay-reflection.test.js
node tests/backend/ingestion.test.js
node tests/backend/large-context.test.js

# JS SDK tests
node tests/js-sdk/js-sdk.test.js

# Note: Backend server must be running on localhost:8080 before running tests
```

### Docker
```bash
docker compose up --build -d    # Start OpenMemory backend
docker compose logs -f          # View logs
docker compose down             # Stop services
```

### CLI Tool
```bash
# Install globally from backend/
cd backend
npm link

# Usage
opm add "content" --user u123 --tags tag1,tag2
opm query "search text" --user u123 --limit 5
opm list --user u123
opm delete <memory-id>
opm stats
opm health
```

## Architecture

### Memory System (HSG v3)
- **Core implementation**: `backend/src/memory/hsg.ts`
- **One canonical node per memory** with multiple sector-specific embeddings
- **Five memory sectors** with different decay rates:
  - `episodic`: Personal events, experiences (λ=0.015)
  - `semantic`: Facts, concepts, definitions (λ=0.005)
  - `procedural`: How-to, instructions (λ=0.008)
  - `emotional`: Feelings, sentiment (λ=0.02)
  - `reflective`: Meta-thoughts, insights (λ=0.001)
- **Waypoints**: Single-hop graph connections between related memories
- **Composite scoring**: `0.6×similarity + 0.2×salience + 0.1×recency + 0.1×link_weight`

### Decay System
- **Time-based exponential decay**: `exp(-lambda × days_since_access / (salience + 0.1))`
- **Tiered decay rates**: hot (0.005/day), warm (0.02/day), cold (0.05/day)
- **Automatic execution**: Configured via `OM_DECAY_INTERVAL_MINUTES` (default: 120 min)
- **Implementation**: `backend/src/memory/decay.ts`
- **Memory compression**: Cold memories (<0.25 salience) get fingerprinted for space efficiency

### Temporal Knowledge Graph
- **Location**: `backend/src/temporal_graph/`
- **Stores time-bound facts** with `valid_from`, `valid_to`, `confidence`
- **Enables historical queries** ("what was true on date X")
- **Auto-updates**: New facts automatically invalidate conflicting old facts
- **Endpoints**: `/api/temporal/*` for fact storage, timeline queries, comparison

### Server Architecture
- **Entry point**: `backend/src/server/index.ts`
- **HTTP server**: Uses custom server (`backend/src/server/server.js`)
- **Routes**: Modular route handlers in `backend/src/server/routes/`
- **Middleware**: CORS, authentication, request tracking
- **MCP integration**: `backend/src/ai/mcp.ts` (Model Context Protocol at `/mcp` endpoint)
- **LangGraph mode**: Optional graph-based memory operations (`OM_MODE=langgraph`)

### Configuration System
- **Main config**: `backend/src/core/cfg.ts` - loads from `.env`
- **Performance tiers**: `fast`, `smart`, `deep`, `hybrid` (affects vector dim, cache, throughput)
- **Tier settings**:
  - `fast`: 256-dim, 2 cache segments, 32 active queries
  - `smart`: 384-dim, 3 segments, 64 queries
  - `deep`: 1536-dim, 5 segments, 128 queries
  - `hybrid`: 256-dim + keyword BM25, 3 segments, 64 queries
- **Must set `OM_TIER` manually** - no auto-detection

### Database
- **Metadata storage**: SQLite (default) or PostgreSQL (`OM_METADATA_BACKEND`)
- **Vector storage**: SQLite (default), PgVector, or Weaviate (`OM_VECTOR_BACKEND`)
- **Models**: `backend/src/core/models.ts`
- **DB abstraction**: `backend/src/core/db.ts`
- **Migration system**: `backend/src/core/migrate.ts`

### Embedding Providers
- **Configuration**: `backend/src/memory/embed.ts`
- **Supported**: OpenAI, Gemini, AWS Bedrock, Ollama, Local models, Synthetic
- **Mode selection**:
  - `simple`: Single batch call for all sectors (recommended)
  - `advanced`: 5 separate calls per sector (higher precision)
- **Tier interaction**: `fast`/`hybrid` use synthetic regardless of `OM_EMBEDDINGS`

## Important Configuration

### Required Environment Variables
```bash
OM_TIER=hybrid              # REQUIRED: fast|smart|deep|hybrid
OM_PORT=8080                # Server port
OM_DB_PATH=./data/openmemory.sqlite
OM_API_KEY=your-secret-key  # Authentication (leave empty for dev)
```

### Embedding Provider Setup
```bash
OM_EMBEDDINGS=openai        # Provider: openai|gemini|aws|ollama|synthetic
OM_EMBED_MODE=simple        # simple|advanced
OPENAI_API_KEY=sk-...       # Required for OpenAI
GEMINI_API_KEY=...          # Required for Gemini
```

### Performance Tuning
```bash
OM_DECAY_INTERVAL_MINUTES=120     # Decay cycle frequency
OM_DECAY_THREADS=3                # Parallel decay workers
OM_AUTO_REFLECT=false             # Auto-clustering of similar memories
OM_COMPRESSION_ENABLED=false      # Content compression for large memories
```

## Key Implementation Details

### Memory Storage Flow
1. Content → sector classification (`backend/src/memory/hsg.ts:classify_sectors()`)
2. Generate embeddings per sector (`backend/src/memory/embed.ts`)
3. Store in metadata + vector backends
4. Create waypoints to related memories
5. Initialize salience and decay parameters

### Query Flow
1. Query text → sector prediction
2. Generate query embeddings for predicted sectors
3. Vector search in sector-specific indices
4. One-hop waypoint expansion
5. Composite scoring and ranking
6. Optional reinforcement (increase salience on hit)

### Decay Process
1. Runs every `OM_DECAY_INTERVAL_MINUTES`
2. Parallel processing with `OM_DECAY_THREADS` workers
3. Calculate decay factor based on time elapsed and salience
4. Update salience values
5. Compress cold memories (<0.25 threshold)
6. Prune weak waypoints (weekly)

### MCP Server
- **Protocol**: Model Context Protocol for AI agent integration
- **Endpoint**: `POST /mcp` (HTTP transport)
- **Tools**: `openmemory_query`, `openmemory_store`, `openmemory_list`, `openmemory_get`, `openmemory_reinforce`
- **Configuration**: Add to `~/.claude.json` or `.mcp.json`
- **Breaking change v2.1.0**: Tool names use underscores (not dots)

### Dashboard API Integration
- **API client**: `dashboard/lib/api.ts`
- **Environment**: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_API_KEY`
- **Routes**: Memory browser, timeline, chat, decay visualization, settings
- **Components**: `dashboard/components/` (React/Next.js with Radix UI)

## Testing

### Test Structure
- **Backend tests**: Node.js scripts in `tests/backend/`
- **SDK tests**: `tests/js-sdk/js-sdk.test.js`
- **Custom assertions**: `assert()`, `assertEqual()`, `assertTrue()`, `assertProperty()`
- **Prerequisites**: Backend server must be running on port 8080

### Running Specific Tests
```bash
# API functionality
node tests/backend/api.test.js

# Decay and reflection
node tests/backend/decay-reflection.test.js

# Document/audio/video ingestion
node tests/backend/ingestion.test.js

# Large context handling
node tests/backend/large-context.test.js
```

## Common Workflows

### Adding a New API Endpoint
1. Create route handler in `backend/src/server/routes/`
2. Import and register in `backend/src/server/routes/index.ts`
3. Add authentication if needed (check middleware)
4. Update API documentation

### Modifying Memory Behavior
1. Core logic: `backend/src/memory/hsg.ts`
2. Decay parameters: `backend/src/memory/decay.ts`
3. Sector classification: Update patterns in `hsg.ts:sector_configs`
4. Run decay manually: `opm stats` to verify changes

### Adding Dashboard Features
1. Create component in `dashboard/components/`
2. Add page in `dashboard/app/`
3. Update API calls in `dashboard/lib/api.ts`
4. Use Radix UI components for consistency

### Debugging Embedding Issues
- Check tier configuration (`OM_TIER` vs `OM_EMBEDDINGS`)
- Warning: "Embedding configuration mismatch" means tier uses synthetic but storage uses semantic
- Fix: Set `OM_TIER=deep` for full semantic embeddings
- Verify provider API keys in `.env`

## Project Standards

- **TypeScript**: Strict typing in backend, use interfaces for data structures
- **Error handling**: Try-catch with console.error for async operations
- **Async/await**: Preferred over promise chains
- **Database**: Use parameterized queries, never string concatenation
- **API responses**: Consistent JSON format with success/error states
- **Logging**: Use `console.log` with prefixes like `[DECAY]`, `[SERVER]`, `[HSG]`
- **Environment variables**: Always provide defaults in `cfg.ts`
- **Security**: API key authentication for write operations, PII scrubbing hooks available

## Migration and Data Import
- **Tool location**: `migrate/index.js`
- **Supported sources**: Zep, Mem0, Supermemory
- **Usage**: `node index.js --from mem0 --api-key KEY --verify`
- **Rate limiting**: Automatic (1-25 req/s depending on provider)
- **Output**: JSONL format for portability
- **Verification mode**: `--verify` flag checks import integrity
- all .md files to create for documentation should go into docs/, every plan into plans/ directories