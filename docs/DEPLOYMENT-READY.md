# 🚀 OpenMemory Kubernetes Deployment - READY

**Status:** ✅ **READY FOR PRODUCTION DEPLOYMENT**
**Date:** 2025-11-23
**Version:** 1.2.0
**Target:** memory.treso2.com

---

## 📋 What Was Implemented

### ✅ Dashboard Authentication with NextAuth.js JWT
- NextAuth.js JWT session authentication for dashboard UI (`/ui`)
- API key authentication for backend API (`/`)
- PostgreSQL-backed user management
- Secure session handling with HTTP-only cookies

### ✅ Path-Based Routing
- **Dashboard UI**: `https://memory.treso2.com/ui` (requires email/password login)
- **Backend API**: `https://memory.treso2.com/` (requires API key header)
- **MCP Server**: `https://memory.treso2.com/mcp` (requires API key header)
- **Health Check**: `https://memory.treso2.com/health` (no auth)

### ✅ Security Features
- HTTPS enforced via cert-manager (Let's Encrypt)
- Rate limiting: 50 requests/second per IP
- Security headers (XSS, frame options, etc.)
- CORS configured for memory.treso2.com
- API keys and NextAuth secrets stored in Kubernetes secrets
- Bcrypt password hashing
- JWT session tokens with HTTP-only cookies

### ✅ AI Tools Integration
- Claude Code can connect to MCP server
- CLI tools can access REST API
- No browser authentication required for programmatic access

---

## 📦 Deployment Package

All files are ready in `/Users/eric/Dev/OpenMemory/k8s/`:

```
k8s/
├── namespace.yaml                    # Namespace definition
├── configmap.yaml                    # Environment variables
├── secret.yaml                       # API keys and DB credentials
├── postgres-statefulset.yaml         # PostgreSQL database
├── postgres-service.yaml             # PostgreSQL service
├── openmemory-deployment.yaml        # Backend deployment
├── openmemory-service.yaml           # Backend service
├── dashboard-deployment.yaml         # Dashboard deployment (NEW)
├── ingress.yaml                      # nginx-ingress with auth (UPDATED)
├── pvc-postgres.yaml                 # PostgreSQL persistent volume
├── pvc-openmemory.yaml              # Backend persistent volume
├── kustomization.yaml               # Kustomize configuration
└── scripts/
    ├── create-dashboard-user.sh     # Create dashboard users
    ├── delete-dashboard-user.sh     # Remove dashboard users
    ├── list-dashboard-users.sh      # List all dashboard users
    └── update-dashboard-password.sh # Update user passwords
```

---

## 🚀 Deploy Now (4 Commands)

```bash
# 1. Navigate to k8s directory
cd /Users/eric/Dev/OpenMemory/k8s

# 2. Review and update secrets (IMPORTANT!)
vim secret.yaml
# Update: OM_API_KEY, POSTGRES_PASSWORD

# 3. Create dashboard user
./scripts/create-dashboard-user.sh admin admin@example.com
# Enter a strong password when prompted

# 4. Deploy everything
kubectl apply -k .
```

### Wait for Deployment (2-5 minutes)
```bash
# Watch pods come up
kubectl get pods -n openmemory -w

# Or wait for ready status
kubectl wait --for=condition=ready pod -l app=openmemory -n openmemory --timeout=300s
kubectl wait --for=condition=ready pod -l app=dashboard -n openmemory --timeout=300s
```

---

## ✅ Verify Deployment

### 1. Check All Pods Running
```bash
kubectl get pods -n openmemory
```

**Expected Output:**
```
NAME                          READY   STATUS    RESTARTS   AGE
openmemory-xxxxxxxxxx-xxxxx   1/1     Running   0          2m
dashboard-xxxxxxxxxx-xxxxx    1/1     Running   0          2m
postgres-0                    1/1     Running   0          2m
```

### 2. Check Ingress and Certificate
```bash
kubectl get ingress -n openmemory
kubectl get certificate -n openmemory
```

**Expected Output:**
```
NAME                 CLASS   HOSTS                 ADDRESS         PORTS     AGE
openmemory-ingress   nginx   memory.treso2.com     x.x.x.x         80, 443   2m

NAME             READY   SECRET          AGE
openmemory-tls   True    openmemory-tls  3m
```

### 3. Test Health Check (No Auth)
```bash
curl https://memory.treso2.com/health
```

**Expected:**
```json
{"status":"healthy","version":"1.2.0"}
```

### 4. Test Dashboard (JWT Session Auth)
```bash
# Without session - should return 200 and show login page
curl -I https://memory.treso2.com/ui

# Open in browser and login
open https://memory.treso2.com/ui
# Login with: admin@example.com / YOUR_PASSWORD
```

### 5. Test API (API Key Auth, No Browser Auth)
```bash
# Get API key
API_KEY=$(kubectl get secret openmemory-secrets -n openmemory -o jsonpath='{.data.OM_API_KEY}' | base64 -d)

# Test API - no browser auth prompt
curl -H "x-api-key: $API_KEY" \
  -H "Content-Type: application/json" \
  -X POST https://memory.treso2.com/memory/store \
  -d '{"content":"test memory","user_id":"user123"}'
```

**Expected:**
```json
{"id":"mem_xxx","status":"stored"}
```

### 6. Test in Browser
1. Open: `https://memory.treso2.com/ui`
2. Should see login page with email/password form
3. Enter email `admin@example.com` and your password
4. Dashboard should load successfully with JWT session

---

## 🔑 Access Points Summary

| Service | URL | Authentication | Purpose |
|---------|-----|----------------|---------|
| **Dashboard** | https://memory.treso2.com/ui | NextAuth.js JWT (email/password) | Human users via browser |
| **Backend API** | https://memory.treso2.com/ | API Key (`x-api-key` header) | CLI tools, integrations |
| **MCP Server** | https://memory.treso2.com/mcp | API Key | Claude Code, AI tools |
| **Health** | https://memory.treso2.com/health | None | Monitoring systems |

---

## 👥 User Management

### Add User
```bash
cd /Users/eric/Dev/OpenMemory/k8s
./scripts/create-dashboard-user.sh john john@example.com
# Enter password when prompted
```

### Remove User
```bash
./scripts/delete-dashboard-user.sh john@example.com
```

### List Users
```bash
./scripts/list-dashboard-users.sh
```

### Update Password
```bash
./scripts/update-dashboard-password.sh admin@example.com
# Enter new password
```

---

## 🤖 Integrate with Claude Code

Get your API key:
```bash
kubectl get secret openmemory-secrets -n openmemory -o jsonpath='{.data.OM_API_KEY}' | base64 -d
```

Add to `.mcp.json` or `~/.claude.json`:
```json
{
  "mcpServers": {
    "openmemory": {
      "type": "http",
      "url": "https://memory.treso2.com/mcp",
      "headers": {
        "x-api-key": "YOUR_API_KEY_HERE"
      }
    }
  }
}
```

Test connection:
```bash
# Claude Code should be able to connect without browser authentication
claude mcp test openmemory
```

---

## 📊 Monitoring

### View Logs
```bash
# Dashboard logs
kubectl logs -f -n openmemory -l app=dashboard

# Backend logs
kubectl logs -f -n openmemory -l app=openmemory

# All logs
kubectl logs -f -n openmemory --all-containers=true
```

### Resource Usage
```bash
# CPU and memory
kubectl top pods -n openmemory

# Storage
kubectl get pvc -n openmemory
```

### Check Ingress
```bash
# Ingress details
kubectl describe ingress openmemory-ingress -n openmemory

# nginx-ingress controller logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx
```

---

## 🔧 Common Operations

### Restart Deployments
```bash
kubectl rollout restart deployment/openmemory -n openmemory
kubectl rollout restart deployment/dashboard -n openmemory
```

### Update Image Version
```bash
kubectl set image deployment/dashboard \
  dashboard=teknologista/openmemory-dashboard:1.3.0 \
  -n openmemory
```

### Update Configuration
```bash
# Edit configmap
kubectl edit configmap openmemory-config -n openmemory

# Restart to apply
kubectl rollout restart deployment/openmemory -n openmemory
kubectl rollout restart deployment/dashboard -n openmemory
```

### Scale Deployments
```bash
kubectl scale deployment/dashboard --replicas=3 -n openmemory
kubectl scale deployment/openmemory --replicas=3 -n openmemory
```

---

## 🚨 Troubleshooting

### Issue: Pods Not Starting
```bash
kubectl get events -n openmemory --sort-by='.lastTimestamp'
kubectl describe pod <pod-name> -n openmemory
kubectl logs -n openmemory <pod-name>
```

### Issue: Dashboard Login Fails
```bash
# Verify NextAuth secret exists
kubectl get secret nextauth-secret -n openmemory

# Check dashboard users
./scripts/list-dashboard-users.sh

# Check dashboard logs
kubectl logs -n openmemory -l app=dashboard --tail=50

# Recreate user if needed
./scripts/create-dashboard-user.sh admin admin@example.com
```

### Issue: CORS Errors
```bash
# Check backend CORS configuration
kubectl logs -n openmemory -l app=openmemory | grep CORS

# Verify configmap
kubectl get configmap openmemory-config -n openmemory -o yaml
```

### Issue: Certificate Not Ready
```bash
# Check certificate status
kubectl describe certificate openmemory-tls -n openmemory

# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager
```

**See detailed troubleshooting:** `k8s/README-AUTHENTICATION.md`

---

## 📚 Documentation

- **Quick Start**: `QUICK-START.md`
- **Deployment Checklist**: `DEPLOYMENT-CHECKLIST.md`
- **Full Deployment Guide**: `k8s/README-AUTHENTICATION.md`
- **Implementation Summary**: `IMPLEMENTATION-SUMMARY.md`
- **Migration Plan**: `plans/dashboard-nextauth-jwt-migration.md`

---

## 🏗️ Architecture

```
┌─────────────┐
│   Internet  │
└──────┬──────┘
       │
       ▼
┌─────────────────────────────────────────────────┐
│  nginx-ingress Controller                       │
│  (memory.treso2.com)                           │
│                                                 │
│  Annotations:                                   │
│  - auth-type: basic                            │
│  - auth-secret: basic-auth                     │
│  - configuration-snippet:                       │
│      if ($request_uri !~ ^/ui) {               │
│        set $auth_basic off;                    │
│      }                                          │
└─────────┬──────────────┬────────────────────────┘
          │              │
          │              │
  /ui/** │              │ /**
  (Auth) │              │ (No Browser Auth)
          │              │
          ▼              ▼
   ┌──────────┐   ┌──────────────┐
   │Dashboard │   │   Backend    │
   │ :3000    │   │   :8080      │
   │          │   │              │
   │ UI       │   │ - API        │
   │ Assets   │   │ - MCP        │
   │          │   │ - Health     │
   └──────────┘   └──────┬───────┘
                         │
                         ▼
                  ┌──────────────┐
                  │  PostgreSQL  │
                  │    :5432     │
                  └──────────────┘
```

---

## ✅ Final Pre-Deployment Checklist

- [ ] **DNS configured**: `memory.treso2.com` → ingress IP
- [ ] **Secrets reviewed**: `k8s/secret.yaml` (OM_API_KEY, POSTGRES_PASSWORD)
- [ ] **cert-manager installed**: For TLS certificates
- [ ] **nginx-ingress installed**: Controller running
- [ ] **kubectl configured**: Connected to cluster
- [ ] **Basic auth created**: `./scripts/create-basic-auth.sh admin`
- [ ] **Manifests applied**: `kubectl apply -k .`
- [ ] **Pods running**: `kubectl get pods -n openmemory`
- [ ] **Certificate ready**: `kubectl get certificate -n openmemory`
- [ ] **Health check passes**: `curl https://memory.treso2.com/health`
- [ ] **Dashboard accessible**: Browser auth works
- [ ] **API accessible**: API key auth works

---

## 🎉 Success Criteria

✅ All pods running
✅ TLS certificate issued
✅ Dashboard accessible at `/ui` with auth
✅ Backend API accessible at `/` with API key
✅ MCP server accessible for Claude Code
✅ Health check returns 200 OK
✅ No CORS errors in browser console

---

## 📞 Support

- **GitHub Issues**: https://github.com/caviraoss/openmemory/issues
- **Discord**: https://discord.gg/P7HaRayqTh

---

## 🔐 Security Notes

- ✅ HTTPS enforced
- ✅ Passwords hashed with bcrypt
- ✅ JWT sessions with HTTP-only cookies
- ✅ NextAuth secret stored in Kubernetes secrets
- ✅ API keys stored in Kubernetes secrets
- ✅ Rate limiting enabled (50 req/s)
- ✅ Security headers configured
- ⚠️ Remember to rotate passwords every 90 days
- ⚠️ Monitor authentication logs regularly

---

**Status:** 🟢 **READY FOR DEPLOYMENT**
**Next Step:** Run the 4 deployment commands above
**Estimated Time:** 5-10 minutes

🚀 **Let's deploy!**
