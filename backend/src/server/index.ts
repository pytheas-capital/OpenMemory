const server = require("./server.js");
import { env, tier } from "../core/cfg";
import { run_decay_process, prune_weak_waypoints } from "../memory/hsg";
import { mcp } from "../ai/mcp";
import { routes } from "./routes";
import {
    authenticate_api_request,
    log_authenticated_request,
} from "./middleware/auth";
import { start_reflection } from "../memory/reflect";
import { start_user_summary_reflection } from "../memory/user_summary";
import { sendTelemetry } from "../core/telemetry";
import { req_tracker_mw } from "./routes/dashboard";
import { run_migrations } from "../core/migrate";

const ASC = `   ____                   __  __                                 
  / __ \\                 |  \\/  |                                
 | |  | |_ __   ___ _ __ | \\  / | ___ _ __ ___   ___  _ __ _   _ 
 | |  | | '_ \\ / _ \\ '_ \\| |\\/| |/ _ \\ '_ \` _ \\ / _ \\| '__| | | |
 | |__| | |_) |  __/ | | | |  | |  __/ | | | | | (_) | |  | |_| |
  \\____/| .__/ \\___|_| |_|_|  |_|\\___|_| |_| |_|\\___/|_|   \\__, |
        | |                                                 __/ |
        |_|                                                |___/ `;

const app = server({ max_payload_size: env.max_payload_size });

console.log(ASC);
console.log(`[CONFIG] Vector Dimension: ${env.vec_dim}`);
console.log(`[CONFIG] Cache Segments: ${env.cache_segments}`);
console.log(`[CONFIG] Max Active Queries: ${env.max_active}`);

// Warn about configuration mismatch that causes embedding incompatibility
if (env.emb_kind !== "synthetic" && (tier === "hybrid" || tier === "fast")) {
    console.warn(
        `[CONFIG] ⚠️  WARNING: Embedding configuration mismatch detected!\n` +
        `         OM_EMBEDDINGS=${env.emb_kind} but OM_TIER=${tier}\n` +
        `         Storage will use ${env.emb_kind} embeddings, but queries will use synthetic embeddings.\n` +
        `         This causes semantic search to fail. Set OM_TIER=deep to fix.`
    );
}

app.use(req_tracker_mw());

app.use((req: any, res: any, next: any) => {
    // CORS Configuration
    // Security Model: VPN + API Key Authentication
    //
    // CORS policy enforces browser-level origin restrictions:
    // 1. Whitelisted origins (dashboard, localhost) are allowed
    // 2. Non-whitelisted browser origins are BLOCKED by not setting Access-Control-Allow-Origin
    // 3. Programmatic clients (CLI, MCP, curl, etc.) don't send Origin header - they work fine
    //
    // WARNING: CORS only affects browsers. It does not protect against:
    // - Direct API calls from servers/CLI tools (they don't send Origin header)
    // - Attackers using curl/Postman/scripts
    //
    // Real security layers:
    // 1. VPN network-level protection (primary defense)
    // 2. API key validation (x-api-key header)
    // 3. Basic Auth for dashboard UI
    //
    // Configure allowed origins via OM_ALLOWED_ORIGINS environment variable
    // Example: OM_ALLOWED_ORIGINS=https://memory.treso2.com,http://localhost:3000
    const allowedOrigins = [
        ...env.allowed_origins,
        ...(env.ide_mode ? env.ide_allowed_origins : [])
    ];

    const origin = req.headers.origin;
    if (allowedOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
    } else if (origin) {
        // Block browser requests from non-whitelisted origins
        // Don't set Access-Control-Allow-Origin header - browser will block the request
        // Programmatic clients (CLI/MCP) don't send Origin header, so they're unaffected
        console.warn(`[CORS] Browser request from non-whitelisted origin BLOCKED: ${origin}`);
        // Note: Not setting the CORS header causes browser to block the response
    }

    res.setHeader(
        "Access-Control-Allow-Methods",
        "GET,POST,PUT,DELETE,OPTIONS,PATCH",
    );
    res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type,Authorization,x-api-key",
    );
    // Note: NOT setting Access-Control-Allow-Credentials
    // The API uses API keys (x-api-key header), not cookie/auth-based credentials
    // Setting this to "true" causes browsers to send Basic Auth from /ui to / paths
    // which triggers repeated auth prompts

    if (req.method === "OPTIONS") {
        res.status(200).end();
        return;
    }
    next();
});

app.use(authenticate_api_request);

if (process.env.OM_LOG_AUTH === "true") {
    app.use(log_authenticated_request);
}

routes(app);

mcp(app);
if (env.mode === "langgraph") {
    console.log("[MODE] LangGraph integration enabled");
}

// Run database migrations before starting server and background processes
async function initialize() {
    try {
        console.log(`[INIT] Running database migrations...`);
        await run_migrations();
        console.log(`[INIT] Migrations completed successfully`);
    } catch (error) {
        console.error(`[INIT] Migration failed:`, error);
        console.error(`[INIT] Server will continue, but database schema may be outdated`);
    }

    // Start background processes AFTER migrations complete
    const decayIntervalMs = env.decay_interval_minutes * 60 * 1000;
    console.log(
        `[DECAY] Interval: ${env.decay_interval_minutes} minutes (${decayIntervalMs / 1000}s)`,
    );

    setInterval(async () => {
        console.log("[DECAY] Running HSG decay process...");
        try {
            const result = await run_decay_process();
            console.log(
                `[DECAY] Completed: ${result.decayed}/${result.processed} memories updated`,
            );
        } catch (error) {
            console.error("[DECAY] Process failed:", error);
        }
    }, decayIntervalMs);

    setInterval(
        async () => {
            console.log("[PRUNE] Pruning weak waypoints...");
            try {
                const pruned = await prune_weak_waypoints();
                console.log(`[PRUNE] Completed: ${pruned} waypoints removed`);
            } catch (error) {
                console.error("[PRUNE] Failed:", error);
            }
        },
        7 * 24 * 60 * 60 * 1000,
    );

    // Run initial decay
    run_decay_process()
        .then((result: any) => {
            console.log(
                `[INIT] Initial decay: ${result.decayed}/${result.processed} memories updated`,
            );
        })
        .catch(console.error);

    // Start reflection and summarization processes
    start_reflection();
    start_user_summary_reflection();

    console.log(`[SERVER] Starting on port ${env.port}`);
    app.listen(env.port, () => {
        console.log(`[SERVER] Running on http://localhost:${env.port}`);
        sendTelemetry().catch(() => {
            // ignore telemetry failures
        });
    });
}

initialize();
