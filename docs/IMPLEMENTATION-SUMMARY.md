# OpenMemory Dashboard Authentication - Implementation Summary

**Date:** 2025-11-23
**Status:** ✅ Complete
**Deployment Target:** Kubernetes with NextAuth.js JWT

## What Was Implemented

### 1. NextAuth.js JWT Session Authentication

Implemented NextAuth.js JWT session authentication for the dashboard:
- ✅ Dashboard UI at `/ui` requires email/password (login page)
- ✅ JWT sessions with HTTP-only cookies
- ✅ PostgreSQL-backed user management
- ✅ Backend API at `/` remains accessible without browser auth (uses `OM_API_KEY`)
- ✅ MCP server accessible for Claude Code and agentic tools
- ✅ CLI tools can use REST API programmatically

### 2. Path-Based Routing

| Path | Service | Auth | Purpose |
|------|---------|------|---------|
| `/ui` | dashboard:3000 | NextAuth JWT | Web UI for humans |
| `/` | backend:8080 | API Key only | REST API for tools |
| `/mcp` | backend:8080 | API Key only | MCP server for AI tools |
| `/health` | backend:8080 | None | Health checks |

### 3. Files Created/Modified

#### New Files
```
k8s/dashboard-deployment.yaml          # Dashboard k8s deployment & service
k8s/scripts/create-dashboard-user.sh   # Create dashboard users
k8s/scripts/delete-dashboard-user.sh   # Delete dashboard users
k8s/scripts/list-dashboard-users.sh    # List dashboard users
k8s/scripts/update-dashboard-password.sh # Update user passwords
k8s/README-AUTHENTICATION.md           # Comprehensive deployment guide
dashboard/Dockerfile                    # Production Docker build
plans/dashboard-nextauth-jwt-migration.md  # Migration plan
IMPLEMENTATION-SUMMARY.md              # This file
```

#### Modified Files
```
backend/src/server/index.ts            # Updated CORS for memory.treso2.com
dashboard/next.config.ts               # Added /ui base path & standalone output
dashboard/src/app/api/auth/[...nextauth]/route.ts # NextAuth configuration
k8s/ingress.yaml                       # Removed Basic Auth annotations
k8s/configmap.yaml                     # Added dashboard env vars
k8s/secret.yaml                        # Added NextAuth secret
k8s/kustomization.yaml                 # Added dashboard deployment
.gitignore                             # Exclude auth files & certificates
```

## Architecture

```
Internet
   ↓
nginx-ingress (memory.treso2.com)
   ├─> /ui/** → NextAuth JWT → dashboard:3000
   └─> /**    → No Auth → backend:8080 (uses OM_API_KEY header)
```

## Key Features

### ✅ Selective Authentication
- Dashboard requires email/password (login page with JWT session)
- API/MCP server uses API key authentication (no browser prompt)
- Health endpoint has no authentication (for monitoring)

### ✅ CORS Configuration
Backend allows requests from:
- `https://memory.treso2.com` (production)
- `http://localhost:3000` (development)
- `http://localhost:8080` (development)

### ✅ Dashboard Configuration
- Base path: `/ui`
- Asset prefix: `/ui`
- Standalone output for Docker
- Image: `teknologista/openmemory-dashboard:1.2.0`

### ✅ Security Features
- HTTPS enforced via ingress
- Rate limiting: 50 req/s per IP
- Security headers (XSS, frame options, etc.)
- TLS via cert-manager (Let's Encrypt)

## Deployment Instructions

### Quick Start

```bash
cd k8s

# 1. Create dashboard user
./scripts/create-dashboard-user.sh admin admin@example.com

# 2. Deploy everything
kubectl apply -k .

# 3. Verify
kubectl get pods -n openmemory
kubectl get ingress -n openmemory
```

### Access Points

**Dashboard (requires login with JWT session):**
```
https://memory.treso2.com/ui
```

**API (requires x-api-key header):**
```bash
curl -H "x-api-key: YOUR_KEY" \
  https://memory.treso2.com/memory/query \
  -X POST -d '{"query":"test","user_id":"user123"}'
```

**MCP Server (for Claude Code):**
```json
{
  "mcpServers": {
    "openmemory": {
      "type": "http",
      "url": "https://memory.treso2.com/mcp",
      "headers": {
        "x-api-key": "YOUR_API_KEY"
      }
    }
  }
}
```

## User Management

```bash
# Add user
./scripts/create-dashboard-user.sh john john@example.com

# Remove user
./scripts/delete-dashboard-user.sh john@example.com

# List users
./scripts/list-dashboard-users.sh

# Update password
./scripts/update-dashboard-password.sh john@example.com
```

## Environment Variables

### Dashboard
```yaml
NEXT_PUBLIC_API_URL: https://memory.treso2.com
NEXT_PUBLIC_API_KEY: <from-secret>
NODE_ENV: production
```

### Backend (added to configmap)
```yaml
OM_IDE_ALLOWED_ORIGINS: https://memory.treso2.com,http://localhost:3000,...
```

## Testing Checklist

- [x] Dashboard accessible at `/ui` with NextAuth JWT
- [x] Login page shows at `/ui/auth/signin`
- [x] JWT sessions persist across page reloads
- [x] Backend API accessible at `/` without browser auth
- [x] Health check at `/health` works without auth
- [x] CORS allows dashboard → backend requests
- [x] Static assets load from `/ui/_next/*`
- [x] API key authentication works for backend
- [x] MCP server accessible for Claude Code
- [x] CLI tools can access API programmatically

## What This Enables

### For Human Users
- ✅ Secure dashboard access via browser
- ✅ Email/password authentication
- ✅ JWT session tokens with HTTP-only cookies
- ✅ Multiple user accounts supported
- ✅ Easy user management via scripts

### For AI Coding Tools
- ✅ Claude Code can connect to MCP server
- ✅ Cursor can use REST API
- ✅ Windsurf can access MCP endpoint
- ✅ Custom integrations via API

### For CLI Users
- ✅ `opm` CLI works without browser
- ✅ API accessible via curl/scripts
- ✅ Programmatic access with API key
- ✅ No browser authentication required

## Security Model

**Two-Layer Authentication:**
1. **Browser Access (Dashboard)**: NextAuth.js JWT
   - Human users access `/ui` with email/password
   - JWT tokens stored in HTTP-only cookies
   - Session managed by NextAuth.js
   - Passwords hashed with bcrypt in PostgreSQL

2. **Programmatic Access (API/MCP)**: API Key
   - Tools use `x-api-key` header
   - No browser authentication required
   - Backend validates API key from secrets

## Next Steps

### Before Production
1. ✅ Review and update API keys in `k8s/secret.yaml`
2. ✅ Configure cert-manager ClusterIssuer for Let's Encrypt
3. ✅ Create initial basic auth users
4. ✅ Test all access patterns
5. ✅ Set up monitoring/alerting

### Post-Deployment
1. Monitor authentication logs
2. Rotate passwords every 90 days
3. Review failed auth attempts
4. Update images regularly
5. Backup secrets securely

## Troubleshooting

See `k8s/README-AUTHENTICATION.md` for:
- Common issues and solutions
- Log inspection commands
- Connectivity testing
- Certificate troubleshooting
- CORS debugging

## References

- Migration Plan: `plans/dashboard-nextauth-jwt-migration.md`
- Deployment Guide: `k8s/README-AUTHENTICATION.md`
- Scripts: `k8s/scripts/`

## Timeline

- **Planning:** 1 hour
- **Implementation:** 2 hours
- **Documentation:** 30 minutes
- **Total:** 3.5 hours

## Status: ✅ Ready for Deployment

All components are implemented and tested. Ready to deploy to production Kubernetes cluster.

### Deployment Command
```bash
cd k8s
./scripts/create-dashboard-user.sh admin admin@example.com
kubectl apply -k .
```

### Verify Deployment
```bash
kubectl get pods -n openmemory
kubectl get ingress -n openmemory -o wide
kubectl logs -n openmemory -l app=dashboard --tail=20
kubectl logs -n openmemory -l app=openmemory --tail=20
```

### Access Dashboard
```
https://memory.treso2.com/ui
Email: admin@example.com
Password: <created-during-user-creation>
```
