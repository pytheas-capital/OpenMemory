# OpenMemory Kubernetes - Quick Start Guide

⚡ **Fast deployment guide for OpenMemory with dashboard authentication**

## Prerequisites

- Kubernetes cluster with nginx-ingress controller
- cert-manager installed
- kubectl configured
- DNS: `memory.treso2.com` → cluster ingress IP

## Deploy in 4 Commands

```bash
# 1. Navigate to k8s directory
cd /Users/eric/Dev/OpenMemory/k8s

# 2. Create admin user (will prompt for password)
./scripts/create-dashboard-user.sh admin admin@example.com

# 3. Deploy everything
kubectl apply -k .

# 4. Wait for pods (2-5 minutes)
kubectl wait --for=condition=ready pod -l app=openmemory -n openmemory --timeout=300s
kubectl wait --for=condition=ready pod -l app=dashboard -n openmemory --timeout=300s
```

## Access Points

| Service | URL | Authentication |
|---------|-----|----------------|
| **Dashboard** | https://memory.treso2.com/ui | NextAuth.js JWT (email/password) |
| **Backend API** | https://memory.treso2.com/ | API Key (`x-api-key` header) |
| **MCP Server** | https://memory.treso2.com/mcp | API Key |
| **Health Check** | https://memory.treso2.com/health | None |

## Test Deployment

```bash
# 1. Health check (no auth)
curl https://memory.treso2.com/health

# 2. Dashboard (JWT session auth)
open https://memory.treso2.com/ui
# Email: admin@example.com
# Password: <what you entered>

# 3. API (programmatic access)
API_KEY=$(kubectl get secret openmemory-secrets -n openmemory -o jsonpath='{.data.OM_API_KEY}' | base64 -d)
curl -H "x-api-key: $API_KEY" \
  -H "Content-Type: application/json" \
  -X POST https://memory.treso2.com/memory/store \
  -d '{"content":"test","user_id":"user123"}'
```

## User Management

```bash
# Add user
./scripts/create-dashboard-user.sh john john@example.com

# Remove user
./scripts/delete-dashboard-user.sh john@example.com

# List users
./scripts/list-dashboard-users.sh
```

## Common Commands

```bash
# View logs
kubectl logs -f -n openmemory -l app=dashboard
kubectl logs -f -n openmemory -l app=openmemory

# Check status
kubectl get pods -n openmemory
kubectl get ingress -n openmemory

# Restart deployment
kubectl rollout restart deployment/dashboard -n openmemory
kubectl rollout restart deployment/openmemory -n openmemory

# Delete everything
kubectl delete -k .
```

## Claude Code Integration

Add to `.mcp.json` or `~/.claude.json`:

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

Get API key:
```bash
kubectl get secret openmemory-secrets -n openmemory -o jsonpath='{.data.OM_API_KEY}' | base64 -d
```

## Architecture

```
Internet → nginx-ingress (memory.treso2.com)
   ├─> /ui/** → NextAuth JWT → dashboard:3000 (Browser Access)
   └─> /**    → API Key Auth → backend:8080 (Programmatic Access)
```

## Key Features

✅ **Selective Authentication**
- Dashboard UI requires email/password (login page with JWT session)
- API/MCP server requires only API key (no browser auth)
- Health endpoint has no authentication

✅ **Path-Based Routing**
- Dashboard: `https://memory.treso2.com/ui`
- Backend API: `https://memory.treso2.com/`
- MCP Server: `https://memory.treso2.com/mcp`

✅ **Security**
- HTTPS enforced (Let's Encrypt via cert-manager)
- Rate limiting: 50 req/s per IP
- CORS configured for memory.treso2.com
- Security headers enabled

✅ **AI Tools Compatible**
- Claude Code (via MCP)
- Cursor (via REST API)
- Windsurf (via REST API)
- CLI tools (via REST API)

## Troubleshooting

### Dashboard Login Error
```bash
# Check NextAuth secret exists
kubectl get secret nextauth-secret -n openmemory

# Check dashboard users
./scripts/list-dashboard-users.sh

# Recreate user if missing
./scripts/create-dashboard-user.sh admin admin@example.com
```

### API 401 Error
```bash
# Verify API key
kubectl get secret openmemory-secrets -n openmemory -o yaml
```

### CORS Error
```bash
# Check backend logs
kubectl logs -n openmemory -l app=openmemory | grep CORS
```

### Pods Not Running
```bash
# Check events
kubectl get events -n openmemory --sort-by='.lastTimestamp'

# Check logs
kubectl logs -n openmemory <pod-name>
```

## Documentation

- **Full Guide**: `k8s/README-AUTHENTICATION.md`
- **Deployment Checklist**: `DEPLOYMENT-CHECKLIST.md`
- **Implementation Summary**: `IMPLEMENTATION-SUMMARY.md`
- **Migration Guide**: `plans/dashboard-nextauth-jwt-migration.md`

## Support

- GitHub: https://github.com/caviraoss/openmemory/issues
- Discord: https://discord.gg/P7HaRayqTh

---

**Status:** ✅ Ready for deployment
**Version:** 1.2.0
**Last Updated:** 2025-11-23
