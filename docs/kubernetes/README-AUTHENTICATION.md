# OpenMemory Kubernetes Deployment with Authentication

**⚠️ DEPRECATED**: This document describes the old Basic Auth implementation. OpenMemory now uses NextAuth.js JWT authentication.

**For current implementation, see:** `plans/dashboard-nextauth-jwt-migration.md`

---

## Historical Context

This guide covered deploying OpenMemory to Kubernetes with HTTP Basic Authentication for the dashboard UI while keeping the API and MCP server accessible for programmatic access.

## Architecture Overview

```
Internet → nginx-ingress (with selective auth)
              ├─> /ui/** → Dashboard (requires auth)
              └─> /** → Backend API (no auth - uses OM_API_KEY)
```

### Authentication Strategy

- **Dashboard UI (`/ui`)**: Protected with HTTP Basic Auth (username/password)
- **Backend API (`/`)**: No HTTP auth - uses `OM_API_KEY` header for authentication
- **MCP Server (`/mcp`)**: No HTTP auth - accessible for Claude Code and other tools
- **Health Check (`/health`)**: No auth - for monitoring systems

This approach allows:
- ✅ Human users to access the dashboard securely via browser
- ✅ AI coding tools (Claude Code) to access the API/MCP without browser auth
- ✅ CLI tools to use the REST API programmatically
- ✅ Monitoring systems to check health without credentials

## Prerequisites

1. Kubernetes cluster with nginx-ingress controller installed
2. `kubectl` configured to access your cluster
3. `htpasswd` utility installed locally:
   - Ubuntu/Debian: `sudo apt-get install apache2-utils`
   - macOS: `brew install httpd`
   - Alpine: `apk add apache2-utils`
4. cert-manager installed for TLS certificates (optional but recommended)

## Quick Start

### 1. Create Basic Auth Secret

```bash
cd k8s

# Create the basic auth secret (will prompt for password)
./scripts/create-basic-auth.sh admin

# Add more users later if needed
./scripts/add-user.sh john
./scripts/add-user.sh jane

# List all users
./scripts/list-users.sh
```

### 2. Deploy OpenMemory

```bash
# Apply all manifests (includes backend, dashboard, postgres, ingress)
kubectl apply -k .

# Verify deployments
kubectl get pods -n openmemory
kubectl get svc -n openmemory
kubectl get ingress -n openmemory
```

### 3. Verify Deployment

```bash
# Check all pods are running
kubectl get pods -n openmemory

# Check ingress status
kubectl describe ingress openmemory-ingress -n openmemory

# View dashboard logs
kubectl logs -n openmemory -l app=dashboard --tail=50

# View backend logs
kubectl logs -n openmemory -l app=openmemory --tail=50
```

### 4. Access the Services

**Dashboard (requires auth):**
```bash
# Browser will prompt for username/password
https://memory.treso2.com/ui
```

**Backend API (no browser auth, use API key):**
```bash
# Health check (no auth)
curl https://memory.treso2.com/health

# API calls (with API key from secret)
curl -H "x-api-key: YOUR_API_KEY" https://memory.treso2.com/memory/query \
  -X POST -H "Content-Type: application/json" \
  -d '{"query": "test", "user_id": "user123"}'
```

**MCP Server (for Claude Code):**
```bash
# Claude Code can connect directly to the MCP endpoint
# No browser authentication required
https://memory.treso2.com/mcp
```

## Configuration Details

### Dashboard Configuration

The dashboard is configured with:
- Base path: `/ui`
- Asset prefix: `/ui`
- Standalone output for Docker
- API URL: `https://memory.treso2.com`
- API Key: From `openmemory-secrets` Kubernetes secret

**Environment Variables:**
```yaml
NEXT_PUBLIC_API_URL: https://memory.treso2.com
NEXT_PUBLIC_API_KEY: <from-secret>
NODE_ENV: production
```

### Backend CORS Configuration

The backend allows requests from:
- `https://memory.treso2.com` (production dashboard)
- `http://localhost:3000` (local development)
- `http://localhost:8080` (local development)
- IDE-configured origins (if `OM_IDE_MODE=true`)

### Ingress Configuration

**Selective Authentication:**
```yaml
# Basic Auth ONLY for /ui path (dashboard)
location ~ ^/ui {
  auth_basic "OpenMemory Dashboard";
  auth_basic_user_file /etc/nginx/secrets/basic-auth/auth;
}

# No auth for health check
location = /health {
  auth_basic off;
}
```

**Path Routing:**
- `/ui` → `dashboard-service:3000` (with auth)
- `/` → `openmemory-service:8080` (no browser auth)

## User Management

### Add a User

```bash
./scripts/add-user.sh username
```

### Remove a User

```bash
./scripts/remove-user.sh username
```

### List Users

```bash
./scripts/list-users.sh
```

### Update Password

```bash
# Remove user and add again with new password
./scripts/remove-user.sh username
./scripts/add-user.sh username
```

## Updating Deployments

### Update Dashboard Image

```bash
# Update to specific version
kubectl set image deployment/dashboard \
  dashboard=teknologista/openmemory-dashboard:1.2.0 \
  -n openmemory

# Or restart with latest tag
kubectl rollout restart deployment/dashboard -n openmemory
```

### Update Backend Image

```bash
kubectl set image deployment/openmemory \
  openmemory=teknologista/openmemory:1.2.0 \
  -n openmemory

# Or restart
kubectl rollout restart deployment/openmemory -n openmemory
```

### Update Configuration

```bash
# Edit configmap
kubectl edit configmap openmemory-config -n openmemory

# Restart deployments to pick up changes
kubectl rollout restart deployment/openmemory -n openmemory
kubectl rollout restart deployment/dashboard -n openmemory
```

## TLS/SSL Configuration

The ingress is configured to use cert-manager with Let's Encrypt:

```yaml
cert-manager.io/cluster-issuer: "letsencrypt-prod"
```

**Prerequisites:**
1. Install cert-manager in your cluster
2. Create ClusterIssuer for Let's Encrypt:

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: your-email@example.com
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
    - http01:
        ingress:
          class: nginx
```

Apply the ClusterIssuer:
```bash
kubectl apply -f cluster-issuer.yaml
```

Cert-manager will automatically provision and renew certificates.

## Accessing from Claude Code

Claude Code can connect to the MCP server without browser authentication:

**Add to `.mcp.json` or `~/.claude.json`:**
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

**Or use the CLI:**
```bash
claude mcp add --transport http openmemory https://memory.treso2.com/mcp
```

## Accessing from CLI

The CLI tool (`opm`) can access the API directly:

```bash
# Set environment variables
export OPENMEMORY_URL=https://memory.treso2.com
export OPENMEMORY_API_KEY=your_api_key

# Use the CLI
opm add "test memory" --user user123
opm query "search text" --user user123
opm stats
```

## Troubleshooting

### Dashboard Returns 401 Unauthorized

```bash
# Check if basic-auth secret exists
kubectl get secret basic-auth -n openmemory

# View secret contents
kubectl get secret basic-auth -n openmemory -o yaml

# Verify users in secret
kubectl get secret basic-auth -n openmemory \
  -o jsonpath='{.data.auth}' | base64 -d

# Check ingress configuration
kubectl describe ingress openmemory-ingress -n openmemory
```

### Dashboard Not Loading / 502 Bad Gateway

```bash
# Check dashboard pods
kubectl get pods -n openmemory -l app=dashboard

# View logs
kubectl logs -n openmemory -l app=dashboard --tail=100

# Check service
kubectl get svc dashboard-service -n openmemory

# Test direct pod access
kubectl port-forward -n openmemory svc/dashboard-service 3000:3000
# Then access http://localhost:3000/ui
```

### CORS Errors in Browser Console

```bash
# Check backend CORS configuration
kubectl logs -n openmemory -l app=openmemory --tail=100 | grep CORS

# Verify allowed origins in configmap
kubectl get configmap openmemory-config -n openmemory -o yaml | grep ALLOWED_ORIGINS

# Check ingress CORS annotations
kubectl get ingress openmemory-ingress -n openmemory -o yaml | grep cors
```

### API Calls Return 401/403

```bash
# Verify API key is configured
kubectl get secret openmemory-secrets -n openmemory -o yaml

# Test API with correct key
curl -H "x-api-key: YOUR_KEY" https://memory.treso2.com/health

# Check backend logs for auth errors
kubectl logs -n openmemory -l app=openmemory --tail=50 | grep -i auth
```

### Certificate Issues

```bash
# Check certificate status
kubectl get certificate -n openmemory

# View cert-manager logs
kubectl logs -n cert-manager -l app=cert-manager

# Describe certificate for details
kubectl describe certificate openmemory-tls -n openmemory
```

### Dashboard Can't Connect to Backend

```bash
# Verify dashboard environment variables
kubectl get deployment dashboard -n openmemory -o yaml | grep -A 10 env

# Check if API key is properly mounted
kubectl exec -n openmemory -it deployment/dashboard -- env | grep API

# Test backend connectivity from dashboard pod
kubectl exec -n openmemory -it deployment/dashboard -- wget -O- http://openmemory-service:8080/health
```

## Security Considerations

1. **Use Strong Passwords**: Minimum 16 characters with mixed case, numbers, and symbols
2. **Rotate Passwords**: Every 90 days recommended
3. **HTTPS Only**: Always use TLS in production (enforced by ingress)
4. **API Key Security**: Store API keys in Kubernetes secrets, never in code
5. **Rate Limiting**: Configured at 50 requests/second per IP
6. **Security Headers**: Enabled via ingress annotations (XSS, frame options, etc.)
7. **Regular Updates**: Keep dashboard and backend images up to date

## Monitoring

### Check Pod Status

```bash
kubectl get pods -n openmemory -w
```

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
# CPU and memory usage
kubectl top pods -n openmemory

# Node allocation
kubectl describe node
```

### Ingress Events

```bash
# View ingress events
kubectl describe ingress openmemory-ingress -n openmemory

# Check nginx-ingress controller logs
kubectl logs -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx
```

## Backup and Restore

### Backup PostgreSQL Database

```bash
# Create backup
kubectl exec -n openmemory postgres-0 -- \
  pg_dump -U postgres openmemory > backup-$(date +%Y%m%d).sql

# Copy backup to safe location
```

### Restore Database

```bash
# Copy backup to pod
kubectl cp backup-20250123.sql openmemory/postgres-0:/tmp/

# Restore
kubectl exec -n openmemory postgres-0 -- \
  psql -U postgres -d openmemory -f /tmp/backup-20250123.sql
```

### Backup Secrets

```bash
# Export all secrets
kubectl get secrets -n openmemory -o yaml > secrets-backup.yaml

# Encrypt and store safely
gpg -c secrets-backup.yaml
```

## Rollback

### Rollback Deployment

```bash
# View deployment history
kubectl rollout history deployment/dashboard -n openmemory

# Rollback to previous version
kubectl rollout undo deployment/dashboard -n openmemory

# Rollback to specific revision
kubectl rollout undo deployment/dashboard --to-revision=2 -n openmemory
```

### Disable Authentication Temporarily

```bash
# Remove auth from specific path
kubectl annotate ingress openmemory-ingress -n openmemory \
  nginx.ingress.kubernetes.io/configuration-snippet-

# Or edit ingress and remove auth configuration
kubectl edit ingress openmemory-ingress -n openmemory
```

## Support

For issues or questions:
- GitHub Issues: https://github.com/caviraoss/openmemory/issues
- Discord: https://discord.gg/P7HaRayqTh

## References

- [nginx-ingress Documentation](https://kubernetes.github.io/ingress-nginx/)
- [nginx-ingress Basic Auth](https://kubernetes.github.io/ingress-nginx/examples/auth/basic/)
- [cert-manager Documentation](https://cert-manager.io/docs/)
- [Next.js Base Path](https://nextjs.org/docs/app/api-reference/next-config-js/basePath)
