# Ingress Configuration - Split Approach

**⚠️ DEPRECATED**: This document describes the old Basic Auth approach using nginx-ingress snippets. OpenMemory now uses NextAuth.js JWT authentication.

**See:** `plans/dashboard-nextauth-jwt-migration.md` for current implementation.

---

## Historical Context: Why Split Ingresses?

The nginx-ingress controller in this cluster has **disabled configuration snippets** for security reasons. This is a common hardening measure to prevent potential code injection vulnerabilities.

### Original Approach (Doesn't Work)

The original `ingress.yaml` used a single ingress with a `configuration-snippet` to selectively disable Basic Auth:

```yaml
nginx.ingress.kubernetes.io/auth-type: basic
nginx.ingress.kubernetes.io/configuration-snippet: |
  if ($request_uri !~ ^/ui) {
    set $auth_basic off;
  }
```

**Error received:**
```
admission webhook "validate.nginx.ingress.kubernetes.io" denied the request:
nginx.ingress.kubernetes.io/configuration-snippet annotation cannot be used.
Snippet directives are disabled by the Ingress administrator
```

## Current Solution: Split Ingresses

We now use **two separate ingress resources** for clean separation:

### 1. Dashboard Ingress (`ingress-dashboard.yaml`)
- **Path:** `/ui`
- **Service:** `dashboard-service:3000`
- **Authentication:** HTTP Basic Auth (username/password)
- **Purpose:** Human users accessing web UI via browser

```yaml
annotations:
  nginx.ingress.kubernetes.io/auth-type: basic
  nginx.ingress.kubernetes.io/auth-secret: basic-auth
  nginx.ingress.kubernetes.io/auth-realm: "OpenMemory Dashboard - Authentication Required"
```

### 2. API Ingress (`ingress-api.yaml`)
- **Path:** `/` (root - catches everything else)
- **Service:** `openmemory-service:8080`
- **Authentication:** None (API key handled by backend)
- **Purpose:** Programmatic access (AI tools, CLI, API clients)

```yaml
# No auth annotations - allows open access for API/MCP
# Security enforced by:
# 1. VPN network protection
# 2. API key validation (x-api-key header)
```

## Path Routing

nginx-ingress processes ingresses in order of **path specificity**:

1. **More specific paths match first:** `/ui` (Prefix match)
2. **Less specific paths match later:** `/` (Prefix match - catches all)

This means:
- `https://memory.treso2.com/ui` → Dashboard ingress (requires Basic Auth)
- `https://memory.treso2.com/ui/dashboard` → Dashboard ingress (requires Basic Auth)
- `https://memory.treso2.com/api/...` → API ingress (no Basic Auth)
- `https://memory.treso2.com/mcp` → API ingress (no Basic Auth)
- `https://memory.treso2.com/health` → API ingress (no Basic Auth)

## Benefits of Split Ingresses

### ✅ Security
- No need for nginx snippets (which are disabled for security)
- Clear separation of authenticated vs non-authenticated paths
- Each ingress has only the annotations it needs

### ✅ Maintainability
- Each ingress configuration is self-contained
- No complex nginx `if` directives
- Easy to understand which path has which auth

### ✅ Flexibility
- Can apply different rate limits per ingress if needed
- Can apply different CORS rules per ingress
- Can scale ingress controllers independently if needed

## Deployment

Both ingresses are managed via Kustomize:

```yaml
# k8s/kustomization.yaml
resources:
  - ingress-dashboard.yaml  # /ui with Basic Auth
  - ingress-api.yaml        # / without Basic Auth
```

Deploy with:
```bash
kubectl apply -k k8s/
```

## Verification

Check both ingresses are created:
```bash
kubectl get ingress -n openmemory

NAME                           CLASS   HOSTS               ADDRESS   PORTS
openmemory-api-ingress         nginx   memory.treso2.com   x.x.x.x   80, 443
openmemory-dashboard-ingress   nginx   memory.treso2.com   x.x.x.x   80, 443
```

Test authentication:
```bash
# Dashboard - should require auth
curl -I https://memory.treso2.com/ui
# Expected: 401 Unauthorized with WWW-Authenticate header

# API - no browser auth (uses API key)
curl -H "x-api-key: YOUR_KEY" https://memory.treso2.com/health
# Expected: 200 OK
```

## Migration from Old Configuration

If you have the old `ingress.yaml` deployed:

```bash
# Delete old single ingress
kubectl delete ingress openmemory-ingress -n openmemory

# Apply new split ingresses
kubectl apply -k k8s/
```

The old configuration is preserved as `ingress.yaml.old` for reference.

## Security Model

This configuration implements a layered security approach:

1. **Network Layer:** VPN protection (all traffic goes through VPN)
2. **Application Layer:**
   - Dashboard UI: HTTP Basic Auth (browser-based)
   - Backend API: API key validation (x-api-key header)
3. **Transport Layer:** TLS/HTTPS enforced

**CORS is intentionally permissive** because:
- Application is behind VPN
- Real security is API key + VPN
- API/MCP must be accessible from various origins (AI tools, CLI)

## Troubleshooting

### Dashboard shows API auth instead of Basic Auth
- Check that `/ui` path is going to dashboard ingress
- Verify Basic Auth annotations are present
- Check ingress order (dashboard should be listed first in kubectl get)

### API requests get 401 from Basic Auth
- Check that API paths are going to API ingress (not dashboard)
- Verify API ingress has no auth annotations
- Check path matching order

### Both ingresses show same IP but different behavior
- This is correct - same load balancer, different path routing
- nginx-ingress controller handles routing based on path

## References

- [nginx-ingress Path Matching](https://kubernetes.github.io/ingress-nginx/user-guide/ingress-path-matching/)
- [nginx-ingress Annotations](https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/annotations/)
- [Why Snippets Are Disabled](https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/configmap/#allow-snippet-annotations)
