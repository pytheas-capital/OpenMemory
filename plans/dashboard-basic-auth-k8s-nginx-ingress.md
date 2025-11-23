# OpenMemory Dashboard - Kubernetes nginx-ingress Basic Authentication

**Created:** 2025-11-23
**Status:** Implementation
**Deployment:** Kubernetes with nginx-ingress controller

## Overview

Implement HTTP Basic Authentication using Kubernetes nginx-ingress controller with path-based routing:
- **Backend API:** `https://memory.treso2.com/` (root path)
- **Dashboard:** `https://memory.treso2.com/ui` (UI path)
- **Authentication:** HTTP Basic Auth via nginx-ingress annotations

## Architecture

```
Internet → nginx-ingress (Basic Auth)
              ├─> /ui/** → Dashboard Service (Next.js :3000)
              └─> /** → Backend Service (Node.js :8080)
```

## Routing Strategy

| Path | Service | Port | Auth | Description |
|------|---------|------|------|-------------|
| `/` | backend | 8080 | Yes | Backend API root |
| `/api/*` | backend | 8080 | Yes | Backend API endpoints |
| `/health` | backend | 8080 | No | Health check (no auth) |
| `/ui` | dashboard | 3000 | Yes | Dashboard home |
| `/ui/*` | dashboard | 3000 | Yes | Dashboard pages |
| `/ui/_next/*` | dashboard | 3000 | Yes | Next.js static assets |

## Implementation Steps

### 1. Create Basic Auth Secret

Generate htpasswd file and create Kubernetes secret:

```bash
# Generate password file
htpasswd -c auth admin
# Password: <enter-secure-password>

# Create Kubernetes secret
kubectl create secret generic basic-auth \
  --from-file=auth \
  --namespace=openmemory

# Verify secret
kubectl get secret basic-auth -n openmemory -o yaml
```

### 2. Update Backend CORS Configuration

Backend needs to allow requests from `https://memory.treso2.com`:

**File: `backend/src/server/index.ts`**

Update CORS middleware:

```typescript
app.use((req: any, res: any, next: any) => {
    const allowedOrigins = [
        "https://memory.treso2.com",
        "http://localhost:3000",
        "http://localhost:8080",
        ...(env.ide_mode ? env.ide_allowed_origins : [])
    ];

    const origin = req.headers.origin;
    if (allowedOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
    }

    res.setHeader(
        "Access-Control-Allow-Methods",
        "GET,POST,PUT,DELETE,OPTIONS,PATCH",
    );
    res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type,Authorization,x-api-key",
    );
    res.setHeader("Access-Control-Allow-Credentials", "true");

    if (req.method === "OPTIONS") {
        res.status(200).end();
        return;
    }
    next();
});
```

### 3. Update ConfigMap with CORS Settings

**File: `k8s/configmap.yaml`**

Add allowed origins for CORS:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: openmemory-config
  namespace: openmemory
data:
  # Existing configuration...
  OM_IDE_MODE: "false"
  OM_IDE_ALLOWED_ORIGINS: "https://memory.treso2.com,http://localhost:3000"

  # Dashboard configuration
  NEXT_PUBLIC_API_URL: "https://memory.treso2.com"
```

### 4. Create Dashboard Deployment

**File: `k8s/dashboard-deployment.yaml`**

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dashboard
  namespace: openmemory
  labels:
    app: dashboard
    component: frontend
spec:
  replicas: 2
  selector:
    matchLabels:
      app: dashboard
  template:
    metadata:
      labels:
        app: dashboard
        component: frontend
    spec:
      containers:
        - name: dashboard
          image: teknologista/openmemory-dashboard:latest
          ports:
            - containerPort: 3000
              name: http
          env:
            - name: NEXT_PUBLIC_API_URL
              value: "https://memory.treso2.com"
            - name: NODE_ENV
              value: "production"
            - name: PORT
              value: "3000"
          resources:
            requests:
              memory: "256Mi"
              cpu: "100m"
            limits:
              memory: "512Mi"
              cpu: "500m"
          livenessProbe:
            httpGet:
              path: /ui
              port: 3000
            initialDelaySeconds: 30
            periodSeconds: 10
            timeoutSeconds: 5
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /ui
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 5
            timeoutSeconds: 3
            failureThreshold: 3
---
apiVersion: v1
kind: Service
metadata:
  name: dashboard-service
  namespace: openmemory
  labels:
    app: dashboard
spec:
  type: ClusterIP
  ports:
    - port: 3000
      targetPort: 3000
      protocol: TCP
      name: http
  selector:
    app: dashboard
```

### 5. Update Ingress with Basic Auth and Path Routing

**File: `k8s/ingress.yaml`**

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: openmemory-ingress
  namespace: openmemory
  annotations:
    # Basic Authentication
    nginx.ingress.kubernetes.io/auth-type: basic
    nginx.ingress.kubernetes.io/auth-secret: basic-auth
    nginx.ingress.kubernetes.io/auth-realm: "OpenMemory - Authentication Required"

    # SSL/TLS
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/force-ssl-redirect: "true"

    # File upload size
    nginx.ingress.kubernetes.io/proxy-body-size: "100m"

    # CORS headers
    nginx.ingress.kubernetes.io/enable-cors: "true"
    nginx.ingress.kubernetes.io/cors-allow-origin: "https://memory.treso2.com"
    nginx.ingress.kubernetes.io/cors-allow-methods: "GET, POST, PUT, DELETE, OPTIONS, PATCH"
    nginx.ingress.kubernetes.io/cors-allow-headers: "Content-Type, Authorization, x-api-key"
    nginx.ingress.kubernetes.io/cors-allow-credentials: "true"

    # Security headers
    nginx.ingress.kubernetes.io/configuration-snippet: |
      add_header X-Frame-Options "SAMEORIGIN" always;
      add_header X-Content-Type-Options "nosniff" always;
      add_header X-XSS-Protection "1; mode=block" always;
      add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Rate limiting
    nginx.ingress.kubernetes.io/limit-rps: "10"

    # Cert-manager for Let's Encrypt (uncomment when ready)
    # cert-manager.io/cluster-issuer: "letsencrypt-prod"
spec:
  ingressClassName: nginx
  rules:
    - host: memory.treso2.com
      http:
        paths:
          # Dashboard UI - /ui path
          - path: /ui
            pathType: Prefix
            backend:
              service:
                name: dashboard-service
                port:
                  number: 3000

          # Backend API - root path
          - path: /
            pathType: Prefix
            backend:
              service:
                name: openmemory-service
                port:
                  number: 8080
  tls:
    - hosts:
        - memory.treso2.com
      secretName: openmemory-tls
```

### 6. Update Dashboard for /ui Base Path

**File: `dashboard/next.config.ts`**

```typescript
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: '/ui',
  assetPrefix: '/ui',
  output: 'standalone',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.spectrumdevs.com',
        pathname: '/**',
      },
    ],
  },
  // Ensure trailing slashes are handled properly
  trailingSlash: false,
};

export default nextConfig;
```

**Update API calls in `dashboard/lib/api.ts`:**

```typescript
// API should point to root domain (backend)
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

export const getHeaders = () => {
    const apiKey = process.env.NEXT_PUBLIC_API_KEY
    return {
        'Content-Type': 'application/json',
        ...(apiKey && { 'x-api-key': apiKey }),
    }
}
```

**Update navigation links to include /ui prefix where needed in components.**

### 7. Create Dashboard Dockerfile

**File: `dashboard/Dockerfile`**

```dockerfile
FROM node:20-alpine AS base

# Install dependencies
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

# Build the application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Build with /ui base path
ENV NEXT_TELEMETRY_DISABLED 1
RUN npm run build

# Production image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1
ENV PORT 3000

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy necessary files
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
```

### 8. Update Kustomization

**File: `k8s/kustomization.yaml`**

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

namespace: openmemory

resources:
  - namespace.yaml
  - configmap.yaml
  - secret.yaml
  - pvc-openmemory.yaml
  - pvc-postgres.yaml
  - postgres-statefulset.yaml
  - postgres-service.yaml
  - openmemory-deployment.yaml
  - openmemory-service.yaml
  - dashboard-deployment.yaml
  - ingress.yaml

# Generate basic-auth secret (alternative to manual creation)
secretGenerator:
  - name: basic-auth
    files:
      - auth=auth/.htpasswd
    options:
      disableNameSuffixHash: true
```

### 9. Create Helper Scripts

**File: `k8s/scripts/create-basic-auth.sh`**

```bash
#!/bin/bash

set -e

NAMESPACE="openmemory"
SECRET_NAME="basic-auth"
USERNAME="${1:-admin}"

echo "Creating Basic Auth secret for Kubernetes..."
echo "Namespace: $NAMESPACE"
echo "Username: $USERNAME"
echo ""

# Check if htpasswd is installed
if ! command -v htpasswd &> /dev/null; then
    echo "Error: htpasswd is not installed"
    echo "Install with: sudo apt-get install apache2-utils (Ubuntu/Debian)"
    echo "Or: brew install httpd (macOS)"
    exit 1
fi

# Create temporary auth file
TEMP_FILE=$(mktemp)
trap "rm -f $TEMP_FILE" EXIT

# Prompt for password
echo "Enter password for user '$USERNAME':"
htpasswd -c "$TEMP_FILE" "$USERNAME"

# Add more users if needed
read -p "Add another user? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    while true; do
        read -p "Enter username (or press Enter to finish): " USERNAME
        [ -z "$USERNAME" ] && break
        htpasswd "$TEMP_FILE" "$USERNAME"
    done
fi

# Create or update secret
echo ""
echo "Creating/updating Kubernetes secret..."

kubectl create secret generic "$SECRET_NAME" \
    --from-file=auth="$TEMP_FILE" \
    --namespace="$NAMESPACE" \
    --dry-run=client -o yaml | kubectl apply -f -

echo ""
echo "✅ Basic Auth secret created successfully!"
echo ""
echo "To verify:"
echo "  kubectl get secret $SECRET_NAME -n $NAMESPACE"
echo ""
echo "To view users:"
echo "  kubectl get secret $SECRET_NAME -n $NAMESPACE -o jsonpath='{.data.auth}' | base64 -d"
```

**File: `k8s/scripts/add-user.sh`**

```bash
#!/bin/bash

set -e

NAMESPACE="openmemory"
SECRET_NAME="basic-auth"
USERNAME="$1"

if [ -z "$USERNAME" ]; then
    echo "Usage: $0 <username>"
    exit 1
fi

# Check if htpasswd is installed
if ! command -v htpasswd &> /dev/null; then
    echo "Error: htpasswd is not installed"
    exit 1
fi

echo "Adding user '$USERNAME' to Basic Auth..."

# Get existing auth file
TEMP_FILE=$(mktemp)
trap "rm -f $TEMP_FILE" EXIT

kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" -o jsonpath='{.data.auth}' | base64 -d > "$TEMP_FILE"

# Add new user
htpasswd "$TEMP_FILE" "$USERNAME"

# Update secret
kubectl create secret generic "$SECRET_NAME" \
    --from-file=auth="$TEMP_FILE" \
    --namespace="$NAMESPACE" \
    --dry-run=client -o yaml | kubectl apply -f -

echo "✅ User '$USERNAME' added successfully!"
```

**File: `k8s/scripts/remove-user.sh`**

```bash
#!/bin/bash

set -e

NAMESPACE="openmemory"
SECRET_NAME="basic-auth"
USERNAME="$1"

if [ -z "$USERNAME" ]; then
    echo "Usage: $0 <username>"
    exit 1
fi

# Check if htpasswd is installed
if ! command -v htpasswd &> /dev/null; then
    echo "Error: htpasswd is not installed"
    exit 1
fi

echo "Removing user '$USERNAME' from Basic Auth..."

# Get existing auth file
TEMP_FILE=$(mktemp)
trap "rm -f $TEMP_FILE" EXIT

kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" -o jsonpath='{.data.auth}' | base64 -d > "$TEMP_FILE"

# Remove user
htpasswd -D "$TEMP_FILE" "$USERNAME"

# Update secret
kubectl create secret generic "$SECRET_NAME" \
    --from-file=auth="$TEMP_FILE" \
    --namespace="$NAMESPACE" \
    --dry-run=client -o yaml | kubectl apply -f -

echo "✅ User '$USERNAME' removed successfully!"
```

**File: `k8s/scripts/list-users.sh`**

```bash
#!/bin/bash

NAMESPACE="openmemory"
SECRET_NAME="basic-auth"

echo "Users in Basic Auth:"
echo ""

kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" -o jsonpath='{.data.auth}' \
    | base64 -d \
    | cut -d: -f1

echo ""
```

### 10. Health Check Exception

The `/health` endpoint should bypass authentication for monitoring. Add this annotation to ingress:

```yaml
# In ingress.yaml annotations
nginx.ingress.kubernetes.io/configuration-snippet: |
  location /health {
    auth_basic off;
  }
  add_header X-Frame-Options "SAMEORIGIN" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-XSS-Protection "1; mode=block" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;
```

## Deployment Instructions

### Prerequisites

1. Kubernetes cluster with nginx-ingress controller installed
2. kubectl configured to access the cluster
3. htpasswd utility installed locally

### Deploy Steps

```bash
# 1. Navigate to k8s directory
cd k8s

# 2. Make scripts executable
chmod +x scripts/*.sh

# 3. Create basic auth secret
./scripts/create-basic-auth.sh admin

# 4. Apply all manifests
kubectl apply -k .

# 5. Verify deployments
kubectl get pods -n openmemory
kubectl get svc -n openmemory
kubectl get ingress -n openmemory

# 6. Check ingress status
kubectl describe ingress openmemory-ingress -n openmemory

# 7. Test authentication
curl -I https://memory.treso2.com/ui
# Should return 401 Unauthorized

curl -u admin:password https://memory.treso2.com/ui
# Should return 200 OK or redirect

# 8. Check logs
kubectl logs -n openmemory -l app=dashboard --tail=50
kubectl logs -n openmemory -l app=openmemory --tail=50
```

### Update Deployment

```bash
# Update dashboard image
kubectl set image deployment/dashboard \
  dashboard=teknologista/openmemory-dashboard:latest \
  -n openmemory

# Update backend image
kubectl set image deployment/openmemory \
  openmemory=teknologista/openmemory:latest \
  -n openmemory

# Restart deployments
kubectl rollout restart deployment/dashboard -n openmemory
kubectl rollout restart deployment/openmemory -n openmemory
```

## Testing Checklist

- [ ] Dashboard accessible at `https://memory.treso2.com/ui`
- [ ] Backend API accessible at `https://memory.treso2.com/`
- [ ] Browser prompts for username/password
- [ ] Valid credentials grant access
- [ ] Invalid credentials return 401
- [ ] Health endpoint `/health` works without auth
- [ ] CORS allows requests from dashboard
- [ ] Static assets load correctly (/ui/_next/*)
- [ ] SSL/TLS certificate is valid
- [ ] API calls from dashboard to backend work

## Troubleshooting

### Authentication not working

```bash
# Check secret exists
kubectl get secret basic-auth -n openmemory

# View secret content
kubectl get secret basic-auth -n openmemory -o yaml

# Check ingress annotations
kubectl describe ingress openmemory-ingress -n openmemory | grep auth
```

### Dashboard not loading

```bash
# Check dashboard pods
kubectl get pods -n openmemory -l app=dashboard

# View logs
kubectl logs -n openmemory -l app=dashboard --tail=100

# Check service
kubectl get svc dashboard-service -n openmemory
```

### CORS errors

```bash
# Check backend logs for CORS issues
kubectl logs -n openmemory -l app=openmemory --tail=100 | grep CORS

# Verify configmap
kubectl get configmap openmemory-config -n openmemory -o yaml
```

### Path routing issues

```bash
# Test backend directly
kubectl port-forward -n openmemory svc/openmemory-service 8080:8080
curl http://localhost:8080/health

# Test dashboard directly
kubectl port-forward -n openmemory svc/dashboard-service 3000:3000
curl http://localhost:3000/ui
```

## Security Considerations

1. **HTTPS Only:** Enforce SSL/TLS in production
2. **Strong Passwords:** Minimum 16 characters
3. **Password Rotation:** Every 90 days recommended
4. **Rate Limiting:** Enabled via nginx-ingress annotations
5. **Security Headers:** Configured in ingress annotations
6. **Secret Management:** Use sealed-secrets or external-secrets in production
7. **Monitoring:** Set up alerts for 401 errors (failed auth attempts)

## Rollback Plan

```bash
# Remove authentication temporarily
kubectl patch ingress openmemory-ingress -n openmemory --type=json \
  -p='[{"op": "remove", "path": "/metadata/annotations/nginx.ingress.kubernetes.io~1auth-type"}]'

# Or revert to previous ingress version
kubectl rollout undo deployment/openmemory -n openmemory
kubectl rollout undo deployment/dashboard -n openmemory
```

## Timeline

- Basic auth secret creation: 15 minutes
- Update backend CORS: 15 minutes
- Create dashboard deployment: 30 minutes
- Update ingress configuration: 30 minutes
- Update dashboard for /ui path: 30 minutes
- Testing: 30 minutes

**Total:** 2.5 hours
