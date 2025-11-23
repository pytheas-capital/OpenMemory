# How nginx-ingress Basic Auth Works

**⚠️ DEPRECATED**: This document describes the old Basic Auth implementation. OpenMemory now uses NextAuth.js JWT authentication.

**For current implementation, see:** `plans/dashboard-nextauth-jwt-migration.md`

---

## Historical Overview

The nginx-ingress controller automatically handles Basic Authentication through Kubernetes annotations and secrets. Here's how it worked:

## Architecture

```
Kubernetes Secret (basic-auth)
       ↓
nginx-ingress Controller
       ↓ (mounts secret automatically)
/etc/ingress-controller/auth/basic-auth/auth
       ↓
nginx configuration (auth_basic_user_file)
       ↓
HTTP Request → Auth Check → Backend
```

## How It Works

### 1. Kubernetes Secret Creation

When you run the script:
```bash
./scripts/create-basic-auth.sh admin
```

It creates a Kubernetes secret in the `openmemory` namespace:
```yaml
apiVersion: v1
kind: Secret
metadata:
  name: basic-auth
  namespace: openmemory
type: Opaque
data:
  auth: <base64-encoded-htpasswd-file>
```

### 2. Ingress Annotations

The ingress resource references this secret:
```yaml
annotations:
  nginx.ingress.kubernetes.io/auth-type: basic
  nginx.ingress.kubernetes.io/auth-secret: basic-auth
  nginx.ingress.kubernetes.io/auth-realm: "OpenMemory Dashboard"
```

These annotations tell nginx-ingress controller:
- Use basic authentication
- Get credentials from the `basic-auth` secret in the same namespace
- Display "OpenMemory Dashboard" in the browser auth prompt

### 3. nginx-ingress Controller Processing

The nginx-ingress controller:
1. **Watches** the ingress resource
2. **Reads** the `basic-auth` secret
3. **Extracts** the `auth` key (htpasswd file contents)
4. **Mounts** it to the nginx pod at `/etc/ingress-controller/auth/<namespace>-<secret-name>`
5. **Generates** nginx configuration that uses this file:

```nginx
# Generated nginx config by ingress controller
location / {
  auth_basic "OpenMemory Dashboard";
  auth_basic_user_file /etc/ingress-controller/auth/openmemory-basic-auth;

  # Proxy to backend...
}
```

### 4. Selective Authentication

We use a configuration snippet to disable auth for non-UI paths:

```yaml
nginx.ingress.kubernetes.io/configuration-snippet: |
  # Disable auth for API, MCP, health endpoints
  if ($request_uri !~ ^/ui) {
    set $auth_basic off;
  }
```

This means:
- `/ui` and `/ui/*` → Requires basic auth
- `/`, `/api/*`, `/mcp`, `/health` → No basic auth (uses API key instead)

## Secret Management

### Secret Structure

The `basic-auth` secret must have an `auth` key containing htpasswd-formatted credentials:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: basic-auth
  namespace: openmemory
type: Opaque
data:
  auth: |
    YWRtaW46JGFwcjEkSDY1dnFnUW0kVjJJSDBSNVBQdHJJSTlVQ3BmTmxkMQpqb2hu
    OiRhcHIxJHhZelRocmd1JFVnU3RrYzBCcUF6VEV6WFU5WmNEcC4K
```

When decoded:
```
admin:$apr1$H65vqgQm$V2IH0R5PPtrII9UCpfNld1
john:$apr1$xYzThrgu$UgStkc0BqAzTEzXU9ZcDp.
```

### Why This Works

1. **Automatic Mounting**: nginx-ingress controller automatically mounts secrets referenced in auth annotations
2. **No Manual Configuration**: You don't need to manually mount volumes or configure nginx
3. **Namespace Isolation**: Each namespace's secrets are isolated
4. **Dynamic Updates**: When you update the secret, nginx-ingress reloads automatically

## Verification

### Check Secret Exists

```bash
kubectl get secret basic-auth -n openmemory
```

### View Secret Contents

```bash
kubectl get secret basic-auth -n openmemory -o jsonpath='{.data.auth}' | base64 -d
```

### Check Ingress References Secret

```bash
kubectl get ingress openmemory-ingress -n openmemory -o yaml | grep auth
```

Should show:
```yaml
nginx.ingress.kubernetes.io/auth-secret: basic-auth
nginx.ingress.kubernetes.io/auth-type: basic
```

### Verify nginx-ingress Controller Mounted It

```bash
# Get nginx-ingress controller pod
NGINX_POD=$(kubectl get pods -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx -o jsonpath='{.items[0].metadata.name}')

# Check mounted auth file
kubectl exec -n ingress-nginx $NGINX_POD -- cat /etc/ingress-controller/auth/openmemory-basic-auth
```

## Authentication Flow

### Request to Dashboard (/ui)

```
1. Browser → https://memory.treso2.com/ui
2. nginx-ingress checks: $request_uri =~ ^/ui? YES
3. nginx applies: auth_basic "OpenMemory Dashboard"
4. Browser shows auth prompt
5. User enters: username + password
6. nginx validates against /etc/ingress-controller/auth/openmemory-basic-auth
7. If valid → Proxy to dashboard:3000
8. If invalid → 401 Unauthorized
```

### Request to API (/)

```
1. Client → https://memory.treso2.com/api/...
2. nginx-ingress checks: $request_uri =~ ^/ui? NO
3. nginx sets: $auth_basic off (from configuration-snippet)
4. No browser auth prompt
5. nginx proxies directly to backend:8080
6. Backend checks: x-api-key header
7. If valid API key → Process request
8. If invalid/missing → 401 Unauthorized
```

## Common Issues

### Issue: 401 Even with Correct Credentials

**Cause:** Secret not found or wrong format

**Check:**
```bash
# Verify secret exists
kubectl get secret basic-auth -n openmemory

# Check secret has 'auth' key
kubectl get secret basic-auth -n openmemory -o yaml | grep "^data:" -A 5
```

**Fix:**
```bash
# Recreate secret
./scripts/create-basic-auth.sh admin
```

### Issue: Auth Applied to All Paths (Including API)

**Cause:** Configuration snippet not working

**Check:**
```bash
# View generated nginx config
NGINX_POD=$(kubectl get pods -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n ingress-nginx $NGINX_POD -- cat /etc/nginx/nginx.conf | grep -A 20 "server_name memory.treso2.com"
```

**Fix:** Verify the configuration-snippet annotation is present in ingress.yaml

### Issue: Secret Updates Not Taking Effect

**Cause:** nginx-ingress not reloading

**Fix:**
```bash
# Force ingress controller to reload
kubectl delete pod -n ingress-nginx -l app.kubernetes.io/name=ingress-nginx

# Or restart specific ingress
kubectl annotate ingress openmemory-ingress -n openmemory \
  nginx.ingress.kubernetes.io/force-ssl-redirect="true" --overwrite
```

## Advanced Configuration

### Different Auth Per Path

To have completely separate auth for different paths:

```yaml
# Create two ingress resources

# Ingress 1: Dashboard with auth
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: openmemory-dashboard
  namespace: openmemory
  annotations:
    nginx.ingress.kubernetes.io/auth-type: basic
    nginx.ingress.kubernetes.io/auth-secret: basic-auth
spec:
  rules:
    - host: memory.treso2.com
      http:
        paths:
          - path: /ui
            pathType: Prefix
            backend:
              service:
                name: dashboard-service
                port:
                  number: 3000

# Ingress 2: API without auth
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: openmemory-api
  namespace: openmemory
  annotations:
    # No auth annotations
spec:
  rules:
    - host: memory.treso2.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: openmemory-service
                port:
                  number: 8080
```

### Multiple Secret Files

nginx-ingress supports multiple auth files:

```yaml
annotations:
  nginx.ingress.kubernetes.io/auth-type: basic
  nginx.ingress.kubernetes.io/auth-secret: basic-auth,admin-auth
```

This will check both secrets for valid credentials.

## Security Best Practices

1. **Use Strong Passwords**: Generated by `htpasswd` with bcrypt
2. **Rotate Secrets**: Update passwords every 90 days
3. **Monitor Access**: Check nginx-ingress logs for failed auth
4. **Use HTTPS**: Always use TLS (enforced in ingress)
5. **Limit Rate**: Prevent brute force (configured: 50 req/s)

## References

- [nginx-ingress Basic Auth](https://kubernetes.github.io/ingress-nginx/examples/auth/basic/)
- [nginx-ingress Annotations](https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/annotations/)
- [Apache htpasswd](https://httpd.apache.org/docs/2.4/programs/htpasswd.html)
