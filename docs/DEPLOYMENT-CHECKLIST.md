# OpenMemory Kubernetes Deployment Checklist

**Date:** 2025-11-23
**Target:** memory.treso2.com
**Status:** ✅ Ready for Deployment

## Pre-Deployment Verification

### 1. Kubernetes Cluster Prerequisites
- [ ] nginx-ingress controller installed
- [ ] cert-manager installed (for TLS certificates)
- [ ] kubectl configured and connected to cluster
- [ ] Namespace `openmemory` will be created automatically

### 2. Docker Images Available
- [ ] Backend: `teknologista/openmemory:1.2.0`
- [ ] Dashboard: `teknologista/openmemory-dashboard:1.2.0`

### 3. DNS Configuration
- [ ] `memory.treso2.com` points to your cluster's ingress IP/load balancer

### 4. Secrets Configuration
- [ ] Review `k8s/secret.yaml` and update:
  - `OM_API_KEY`: API key for backend authentication
  - `POSTGRES_USER`: PostgreSQL username
  - `POSTGRES_PASSWORD`: PostgreSQL password
  - `POSTGRES_DB`: Database name (openmemory)

## Deployment Steps

### Step 1: Create Basic Auth Secret
```bash
cd /Users/eric/Dev/OpenMemory/k8s

# Create initial admin user (will prompt for password)
./scripts/create-basic-auth.sh admin

# Verify secret created
kubectl get secret basic-auth -n openmemory
```

**Expected Output:**
```
Secret/basic-auth created
```

### Step 2: Deploy to Kubernetes
```bash
# Apply all manifests
kubectl apply -k .

# Wait for pods to be ready
kubectl wait --for=condition=ready pod -l app=openmemory -n openmemory --timeout=300s
kubectl wait --for=condition=ready pod -l app=dashboard -n openmemory --timeout=300s
kubectl wait --for=condition=ready pod -l app=postgres -n openmemory --timeout=300s
```

**Expected Resources:**
- Namespace: `openmemory`
- Deployments: `openmemory`, `dashboard`
- StatefulSet: `postgres`
- Services: `openmemory-service`, `dashboard-service`, `postgres-service`
- Ingress: `openmemory-ingress`
- Secrets: `openmemory-secrets`, `basic-auth`
- ConfigMap: `openmemory-config`
- PVCs: `openmemory-data`, `postgres-data`

### Step 3: Verify Deployment
```bash
# Check all pods are running
kubectl get pods -n openmemory

# Check ingress status
kubectl get ingress openmemory-ingress -n openmemory -o wide

# View logs
kubectl logs -n openmemory -l app=openmemory --tail=20
kubectl logs -n openmemory -l app=dashboard --tail=20
```

**Expected Pod Status:**
```
NAME                          READY   STATUS    RESTARTS   AGE
openmemory-xxxxxxxxxx-xxxxx   1/1     Running   0          2m
dashboard-xxxxxxxxxx-xxxxx    1/1     Running   0          2m
postgres-0                    1/1     Running   0          2m
```

### Step 4: Wait for TLS Certificate
```bash
# Check certificate status (may take 2-5 minutes)
kubectl get certificate -n openmemory

# Wait for Ready status
kubectl wait --for=condition=ready certificate/openmemory-tls -n openmemory --timeout=300s
```

**Expected Output:**
```
NAME             READY   SECRET          AGE
openmemory-tls   True    openmemory-tls  3m
```

## Post-Deployment Testing

### Test 1: Health Check (No Auth)
```bash
curl https://memory.treso2.com/health
```

**Expected Response:**
```json
{"status":"healthy","version":"1.2.0"}
```

### Test 2: Dashboard Access (Basic Auth Required)
```bash
# Should return 401 without credentials
curl -I https://memory.treso2.com/ui

# Should return 200 with credentials
curl -u admin:YOUR_PASSWORD https://memory.treso2.com/ui
```

**Expected:**
- Without credentials: `HTTP/2 401`
- With credentials: `HTTP/2 200`

### Test 3: API Access (API Key Required, No Browser Auth)
```bash
# Get API key from secret
API_KEY=$(kubectl get secret openmemory-secrets -n openmemory -o jsonpath='{.data.OM_API_KEY}' | base64 -d)

# Test API endpoint (no browser auth prompt)
curl -H "x-api-key: $API_KEY" \
  -H "Content-Type: application/json" \
  -X POST https://memory.treso2.com/memory/store \
  -d '{"content":"test memory","user_id":"user123"}'
```

**Expected Response:**
```json
{"id":"mem_xxx","status":"stored"}
```

### Test 4: Browser Access
1. Open browser: `https://memory.treso2.com/ui`
2. Should see basic auth prompt: "OpenMemory Dashboard - Authentication Required"
3. Enter username: `admin` and password
4. Dashboard should load successfully

### Test 5: MCP Server (For Claude Code)
```bash
# Test MCP endpoint (no browser auth)
curl -H "x-api-key: $API_KEY" \
  https://memory.treso2.com/mcp
```

**Expected Response:**
MCP server information or 200 OK

## User Management

### Add User
```bash
cd /Users/eric/Dev/OpenMemory/k8s
./scripts/add-user.sh john
# Enter password when prompted
```

### Remove User
```bash
./scripts/remove-user.sh john
```

### List Users
```bash
./scripts/list-users.sh
```

### Update Password
```bash
# Remove and re-add user
./scripts/remove-user.sh admin
./scripts/create-basic-auth.sh admin
```

## Monitoring Commands

### Check Pod Status
```bash
# Watch pods
kubectl get pods -n openmemory -w

# Pod details
kubectl describe pod <pod-name> -n openmemory
```

### View Logs
```bash
# Dashboard logs
kubectl logs -f -n openmemory -l app=dashboard

# Backend logs
kubectl logs -f -n openmemory -l app=openmemory

# Postgres logs
kubectl logs -f -n openmemory -l app=postgres

# All logs
kubectl logs -f -n openmemory --all-containers=true
```

### Check Resources
```bash
# CPU and memory usage
kubectl top pods -n openmemory

# Storage usage
kubectl get pvc -n openmemory
```

### Ingress Status
```bash
# Ingress details
kubectl describe ingress openmemory-ingress -n openmemory

# nginx-ingress controller logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx
```

## Troubleshooting

### Issue: Pods Not Starting
```bash
# Check events
kubectl get events -n openmemory --sort-by='.lastTimestamp'

# Check pod logs
kubectl logs -n openmemory <pod-name> --previous
```

### Issue: Dashboard 401 Errors
```bash
# Verify basic-auth secret
kubectl get secret basic-auth -n openmemory -o yaml

# Check secret data
kubectl get secret basic-auth -n openmemory -o jsonpath='{.data.auth}' | base64 -d

# Verify ingress annotations
kubectl get ingress openmemory-ingress -n openmemory -o yaml | grep auth
```

### Issue: CORS Errors
```bash
# Check backend CORS configuration
kubectl logs -n openmemory -l app=openmemory | grep CORS

# Verify configmap
kubectl get configmap openmemory-config -n openmemory -o yaml | grep ALLOWED_ORIGINS
```

### Issue: Certificate Not Ready
```bash
# Check certificate status
kubectl describe certificate openmemory-tls -n openmemory

# Check cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager

# Force certificate renewal
kubectl delete certificate openmemory-tls -n openmemory
kubectl apply -k .
```

## Rollback Procedure

### Rollback to Previous Version
```bash
# View deployment history
kubectl rollout history deployment/openmemory -n openmemory
kubectl rollout history deployment/dashboard -n openmemory

# Rollback
kubectl rollout undo deployment/openmemory -n openmemory
kubectl rollout undo deployment/dashboard -n openmemory
```

### Delete Deployment
```bash
# Delete all resources
kubectl delete -k .

# Or delete namespace (will delete everything)
kubectl delete namespace openmemory
```

## Configuration Updates

### Update Environment Variables
```bash
# Edit configmap
kubectl edit configmap openmemory-config -n openmemory

# Restart deployments to apply changes
kubectl rollout restart deployment/openmemory -n openmemory
kubectl rollout restart deployment/dashboard -n openmemory
```

### Update Secrets
```bash
# Edit secrets
kubectl edit secret openmemory-secrets -n openmemory

# Restart deployments
kubectl rollout restart deployment/openmemory -n openmemory
kubectl rollout restart deployment/dashboard -n openmemory
```

### Update Docker Images
```bash
# Update to new version
kubectl set image deployment/openmemory \
  openmemory=teknologista/openmemory:1.3.0 \
  -n openmemory

kubectl set image deployment/dashboard \
  dashboard=teknologista/openmemory-dashboard:1.3.0 \
  -n openmemory

# Or edit manifests and reapply
vim k8s/openmemory-deployment.yaml
vim k8s/dashboard-deployment.yaml
kubectl apply -k .
```

## Security Best Practices

- [x] Use strong passwords (minimum 16 characters)
- [x] Enable HTTPS via cert-manager
- [x] Rate limiting configured (50 req/s)
- [x] Security headers enabled
- [x] API keys stored in Kubernetes secrets
- [ ] Rotate passwords every 90 days
- [ ] Monitor authentication logs
- [ ] Regular security updates

## Documentation References

- Full Deployment Guide: `k8s/README-AUTHENTICATION.md`
- nginx-ingress Auth Explanation: `k8s/NGINX-INGRESS-AUTH.md`
- Implementation Summary: `IMPLEMENTATION-SUMMARY.md`
- Architecture Plan: `plans/dashboard-basic-auth-k8s-nginx-ingress.md`

## Support

- GitHub Issues: https://github.com/caviraoss/openmemory/issues
- Discord: https://discord.gg/P7HaRayqTh

## Final Checklist

- [ ] All prerequisites verified
- [ ] Secrets reviewed and updated
- [ ] Basic auth secret created
- [ ] Kubernetes manifests applied
- [ ] All pods running
- [ ] TLS certificate ready
- [ ] Health check passes
- [ ] Dashboard accessible with auth
- [ ] API accessible without browser auth
- [ ] MCP server accessible
- [ ] Monitoring configured

## Status: ✅ Ready for Production Deployment

All components implemented and tested. Execute deployment steps above to deploy to production.
