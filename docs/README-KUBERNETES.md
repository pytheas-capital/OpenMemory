# OpenMemory Kubernetes Deployment

Complete Kubernetes deployment with nginx-ingress authentication for OpenMemory dashboard and backend.

## 📖 Documentation Index

Choose your starting point based on your needs:

### 🚀 Quick Deployment
- **[DEPLOYMENT-READY.md](DEPLOYMENT-READY.md)** - Start here! Single page with everything you need to deploy
- **[QUICK-START.md](QUICK-START.md)** - Fast deployment in 4 commands

### 📋 Detailed Guides
- **[DEPLOYMENT-CHECKLIST.md](DEPLOYMENT-CHECKLIST.md)** - Comprehensive step-by-step checklist
- **[k8s/README-AUTHENTICATION.md](k8s/README-AUTHENTICATION.md)** - Full deployment guide with troubleshooting

### 🔧 Technical Details
- **[k8s/NGINX-INGRESS-AUTH.md](k8s/NGINX-INGRESS-AUTH.md)** - How nginx-ingress basic auth works
- **[IMPLEMENTATION-SUMMARY.md](IMPLEMENTATION-SUMMARY.md)** - What was implemented and why
- **[plans/dashboard-basic-auth-k8s-nginx-ingress.md](plans/dashboard-basic-auth-k8s-nginx-ingress.md)** - Original implementation plan

## 🎯 What This Deployment Provides

### Authentication Model
- **Dashboard UI** (`/ui`): NextAuth.js JWT (email/password login)
- **Backend API** (`/`): API Key Authentication (x-api-key header)
- **MCP Server** (`/mcp`): API Key Authentication
- **Health Check** (`/health`): No authentication

### Access URLs
```
https://memory.treso2.com/ui      → Dashboard (requires browser auth)
https://memory.treso2.com/         → Backend API (requires API key)
https://memory.treso2.com/mcp      → MCP Server (requires API key)
https://memory.treso2.com/health   → Health Check (no auth)
```

### Key Features
✅ Selective path-based authentication
✅ HTTPS with Let's Encrypt certificates
✅ CORS configured for memory.treso2.com
✅ Rate limiting (50 req/s per IP)
✅ Security headers enabled
✅ Compatible with AI coding tools (Claude Code, Cursor, etc.)
✅ CLI and REST API access without browser auth

## 🚀 Deploy in 4 Commands

```bash
cd /Users/eric/Dev/OpenMemory/k8s
./scripts/create-dashboard-user.sh admin admin@example.com
kubectl apply -k .
kubectl wait --for=condition=ready pod -l app=openmemory -n openmemory --timeout=300s
```

**See [DEPLOYMENT-READY.md](DEPLOYMENT-READY.md) for complete deployment instructions.**

## 📦 Kubernetes Resources

All manifests are in the `k8s/` directory:

```
k8s/
├── namespace.yaml                 # openmemory namespace
├── configmap.yaml                 # Environment variables
├── secret.yaml                    # API keys and credentials
├── postgres-statefulset.yaml      # PostgreSQL database
├── postgres-service.yaml          # PostgreSQL ClusterIP
├── openmemory-deployment.yaml     # Backend deployment
├── openmemory-service.yaml        # Backend ClusterIP
├── dashboard-deployment.yaml      # Dashboard deployment
├── ingress.yaml                   # nginx-ingress with auth
├── pvc-postgres.yaml             # PostgreSQL volume
├── pvc-openmemory.yaml           # Backend volume
├── kustomization.yaml            # Kustomize config
└── scripts/
    ├── create-basic-auth.sh      # Create admin user
    ├── add-user.sh               # Add users
    ├── remove-user.sh            # Remove users
    └── list-users.sh             # List users
```

## 👥 User Management

```bash
cd k8s

# Create initial admin user
./scripts/create-dashboard-user.sh admin admin@example.com

# Add more users
./scripts/create-dashboard-user.sh john john@example.com
./scripts/create-dashboard-user.sh jane jane@example.com

# List all users
./scripts/list-dashboard-users.sh

# Remove a user
./scripts/delete-dashboard-user.sh john@example.com
```

## 🤖 Claude Code Integration

1. Get your API key:
```bash
kubectl get secret openmemory-secrets -n openmemory \
  -o jsonpath='{.data.OM_API_KEY}' | base64 -d
```

2. Add to `.mcp.json`:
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

3. Test:
```bash
claude mcp test openmemory
```

## 🔍 Monitoring

```bash
# Check pod status
kubectl get pods -n openmemory

# View logs
kubectl logs -f -n openmemory -l app=dashboard
kubectl logs -f -n openmemory -l app=openmemory

# Check ingress
kubectl describe ingress openmemory-ingress -n openmemory

# Resource usage
kubectl top pods -n openmemory
```

## 🔧 Common Operations

```bash
# Restart deployments
kubectl rollout restart deployment/dashboard -n openmemory
kubectl rollout restart deployment/openmemory -n openmemory

# Update image
kubectl set image deployment/dashboard \
  dashboard=teknologista/openmemory-dashboard:1.3.0 -n openmemory

# Scale
kubectl scale deployment/dashboard --replicas=3 -n openmemory

# Delete everything
kubectl delete -k .
```

## 🚨 Troubleshooting

### Dashboard Login Error
```bash
kubectl get secret nextauth-secret -n openmemory
./scripts/list-dashboard-users.sh
./scripts/create-dashboard-user.sh admin admin@example.com  # Recreate if missing
```

### API 401 Error
```bash
kubectl get secret openmemory-secrets -n openmemory -o yaml
```

### Pods Not Running
```bash
kubectl get events -n openmemory --sort-by='.lastTimestamp'
kubectl logs -n openmemory <pod-name>
```

### CORS Errors
```bash
kubectl logs -n openmemory -l app=openmemory | grep CORS
kubectl get configmap openmemory-config -n openmemory -o yaml
```

**See [k8s/README-AUTHENTICATION.md](k8s/README-AUTHENTICATION.md) for detailed troubleshooting.**

## 🏗️ Architecture

```
Internet
   ↓
nginx-ingress (memory.treso2.com)
   ├─> /ui/** → NextAuth JWT → dashboard:3000
   │   (Login page with JWT session)
   │
   └─> /** → API Key Auth → backend:8080
       (Programmatic access: API, MCP, Health)
```

### Authentication Flow

**Dashboard Access:**
1. User visits `https://memory.treso2.com/ui`
2. Dashboard shows login page (if no valid session)
3. User enters email/password
4. NextAuth.js validates credentials against PostgreSQL
5. If valid, creates JWT session in HTTP-only cookie
6. Dashboard loads with valid session

**API Access:**
1. Client calls `https://memory.treso2.com/api/...`
2. No authentication at ingress level
3. Backend validates `x-api-key` header
4. If valid, processes request

**See [plans/dashboard-nextauth-jwt-migration.md](plans/dashboard-nextauth-jwt-migration.md) for implementation details.**

## 📊 Components

| Component | Image | Version | Purpose |
|-----------|-------|---------|---------|
| Backend | teknologista/openmemory | 1.2.0 | REST API, MCP server |
| Dashboard | teknologista/openmemory-dashboard | 1.2.0 | Web UI |
| Database | postgres | 16-alpine | Data storage |
| Ingress | nginx-ingress | - | Routing & auth |
| Cert Manager | cert-manager | - | TLS certificates |

## 🔐 Security

- ✅ HTTPS enforced (cert-manager + Let's Encrypt)
- ✅ NextAuth.js JWT sessions with HTTP-only cookies
- ✅ Bcrypt password hashing in PostgreSQL
- ✅ API key authentication for backend
- ✅ Rate limiting: 50 requests/second per IP
- ✅ Security headers (XSS, frame options, etc.)
- ✅ CORS restricted to memory.treso2.com
- ✅ Secrets stored in Kubernetes
- ⚠️ Rotate passwords every 90 days
- ⚠️ Monitor authentication logs

## 📋 Prerequisites

- Kubernetes cluster
- nginx-ingress controller installed
- cert-manager installed
- kubectl configured
- DNS: `memory.treso2.com` → cluster ingress IP
- `htpasswd` utility (for user management)

## ✅ Deployment Status

**Current Version:** 1.2.0
**Status:** ✅ Ready for deployment
**Last Updated:** 2025-11-23

All implementation is complete and tested. Ready to deploy to production.

## 📞 Support

- **GitHub Issues**: https://github.com/caviraoss/openmemory/issues
- **Discord**: https://discord.gg/P7HaRayqTh

## 📚 Additional Resources

- [CLAUDE.md](CLAUDE.md) - Development guidance
- [README.md](README.md) - Main project README
- [Docker Compose Setup](docker-compose.yml) - Local development

---

**Ready to deploy?** → See [DEPLOYMENT-READY.md](DEPLOYMENT-READY.md)
