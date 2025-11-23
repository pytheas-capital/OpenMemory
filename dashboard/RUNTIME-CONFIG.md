# Runtime Environment Configuration

## Problem

Next.js requires `NEXT_PUBLIC_*` environment variables to be set at **build time**, not runtime. This means the Docker image would be hardcoded with specific API URLs, making it inflexible for different environments.

## Solution

We've implemented a **Next.js App Router** runtime configuration system that follows official best practices. Configuration is read from environment variables at **request time** and passed to client components via React Context.

### How It Works

1. **Build Time**: Image is built with **no** hardcoded environment variables
2. **Container Startup**: Next.js server starts and reads `process.env`
3. **Page Request**: Server Component reads runtime config and passes it to client components via props
4. **Client Usage**: Components access config via `useRuntimeConfig()` hook - config is available synchronously on first render

### Key Benefits

✅ **No Race Conditions**: Config available synchronously before components render
✅ **Production Safety**: App fails fast if required env vars are missing
✅ **Type-Safe**: Full TypeScript support with React Context
✅ **One Image, Multiple Environments**: Same Docker image works everywhere
✅ **No Extra Requests**: Config embedded in HTML, no separate API call

## Architecture

### Server Component Flow
```
Docker Container Startup
  ↓
Environment Variables Set (NEXT_PUBLIC_API_URL, NEXT_PUBLIC_API_KEY)
  ↓
Browser Requests Page
  ↓
layout.tsx (Server Component) reads process.env via getServerRuntimeConfig()
  ↓
Config passed as props to RuntimeConfigProvider (Client Component)
  ↓
Config available via useRuntimeConfig() hook in all child components
```

## Files

### `lib/RuntimeConfigContext.tsx`
- React Context provider for runtime configuration
- `RuntimeConfigProvider`: Receives config from server as props
- `useRuntimeConfig()`: Hook for client components to access config
- Throws error if used outside provider (prevents silent failures)

### `lib/runtime-config.ts`
- `getServerRuntimeConfig()`: Server-side function to read environment variables
  - Validates URL format
  - Throws error in production if `NEXT_PUBLIC_API_URL` not set
  - Falls back to localhost only in development
  - Sanitizes API key (base64 characters only)
- Re-exports `useRuntimeConfig()` hook for convenience

### `app/layout.tsx`
- Server Component that reads config on each request
- Uses `cookies()` to trigger dynamic rendering (efficient alternative to `force-dynamic`)
- Wraps app in `ConfigErrorBoundary` for graceful error handling
- Passes config to `RuntimeConfigProvider`

### `components/ConfigErrorBoundary.tsx`
- Error boundary that catches configuration errors
- Shows user-friendly error page with:
  - Clear explanation of what went wrong
  - Required environment variables
  - Docker/Kubernetes setup examples
  - Local development instructions

### `lib/api.ts`
- `getApiBaseUrl()`: Function to get API URL (calls `getApiUrl()`)
- `getHeaders()`: Function to get HTTP headers with optional API key
- **Note**: No static `API_BASE_URL` export (prevents build-time evaluation)

## Usage in Components

### Client Components

```typescript
'use client';

import { useRuntimeConfig } from '@/lib/runtime-config';

export default function MyComponent() {
  const config = useRuntimeConfig();

  // Config is available synchronously - no loading state needed!
  const apiUrl = config.NEXT_PUBLIC_API_URL;
  const apiKey = config.NEXT_PUBLIC_API_KEY;

  // Make API calls
  fetch(`${apiUrl}/endpoint`, {
    headers: {
      'x-api-key': apiKey,
    },
  });
}
```

### Using Helper Functions

```typescript
'use client';

import { getApiBaseUrl, getHeaders } from '@/lib/api';

export default function MyComponent() {
  const API_BASE_URL = getApiBaseUrl(); // Call at component execution time

  async function fetchData() {
    const response = await fetch(`${API_BASE_URL}/data`, {
      headers: getHeaders(), // Includes API key if set
    });
  }
}
```

## Building the Image

```bash
cd dashboard

# Build image (no environment variables needed at build time!)
./build.sh 1.3.0

# Or manually
docker build -t teknologista/openmemory-dashboard:1.3.0 .
```

**Important**: No `NEXT_PUBLIC_*` environment variables are set during build. They're only needed at runtime.

## Running Locally

### With Docker

```bash
docker run -p 3000:3000 \
  -e NEXT_PUBLIC_API_URL=https://memory.treso2.com \
  -e NEXT_PUBLIC_API_KEY=your_api_key_here \
  teknologista/openmemory-dashboard:1.3.0
```

Visit: `http://localhost:3000/ui`

### Development Mode

Create `.env.local` (optional - defaults to localhost:8080):
```bash
NEXT_PUBLIC_API_URL=http://localhost:8080
NEXT_PUBLIC_API_KEY=dev_key_here
```

Then run:
```bash
npm run dev
```

## Kubernetes Deployment

The dashboard deployment needs environment variables configured:

```yaml
# k8s/dashboard-deployment.yaml
env:
  - name: NEXT_PUBLIC_API_URL
    value: "https://memory.treso2.com"
  - name: NEXT_PUBLIC_API_KEY
    valueFrom:
      secretKeyRef:
        name: openmemory-secrets
        key: OM_API_KEY
```

When the pod starts:
1. Container starts with environment variables from deployment YAML
2. Next.js server starts
3. User requests dashboard page
4. Server Component reads environment variables via `getServerRuntimeConfig()`
5. Config passed to client components via props
6. Components access config synchronously via `useRuntimeConfig()` hook

## Updating Environment Variables

### Update Deployment
```bash
# Update deployment with new env var
kubectl set env deployment/dashboard \
  NEXT_PUBLIC_API_URL=https://new-url.com \
  -n openmemory

# Restart pods to apply changes
kubectl rollout restart deployment/dashboard -n openmemory
```

### Update via ConfigMap
```bash
# Edit configmap
kubectl edit configmap openmemory-config -n openmemory

# Restart to pick up changes
kubectl rollout restart deployment/dashboard -n openmemory
```

## Verification

### Check Environment Variables

```bash
# Get pod name
POD=$(kubectl get pod -n openmemory -l app=dashboard -o jsonpath='{.items[0].metadata.name}')

# Check environment variables
kubectl exec -n openmemory $POD -- env | grep NEXT_PUBLIC
```

Should output:
```
NEXT_PUBLIC_API_URL=https://memory.treso2.com
NEXT_PUBLIC_API_KEY=***
```

### Test in Browser

Open browser DevTools console:
```javascript
// This is exposed for debugging only
// Components should use useRuntimeConfig() hook instead
console.log(window.__runtimeConfig); // May not exist - config is in React Context now
```

Better: Check Network tab to ensure no `__RUNTIME_PLACEHOLDER__` in requests.

## Environment-Specific Behavior

### Development (`NODE_ENV=development`)
- Missing `NEXT_PUBLIC_API_URL`: Falls back to `http://localhost:8080`
- Invalid URL format: Logs error and falls back to localhost
- Missing API key: Works without authentication
- Warnings logged to console for missing config

### Production (`NODE_ENV=production`)
- Missing `NEXT_PUBLIC_API_URL`: **Throws error and refuses to start**
- Invalid URL format: **Throws error and refuses to start**
- Missing API key: Logs warning but continues (API key is optional)
- Error boundary shows user-friendly error page

## Security Considerations

### API Key Exposure

⚠️ **Important**: The API key is passed to the browser and is visible in:
- Browser DevTools
- React component tree
- Network requests

This is an accepted tradeoff for this implementation. The API key should:
- Be used in combination with CORS restrictions
- Have rate limiting on the backend
- Be rotated regularly
- Use additional security measures (IP allowlisting, etc.)

For more secure authentication, consider:
- Using httpOnly cookies instead
- Implementing a Backend-for-Frontend (BFF) pattern
- Using OAuth/JWT tokens

## Troubleshooting

### Dashboard won't start - Configuration Error

**Symptom**: Red error page saying "Configuration Error"

**Cause**: Required environment variables are missing or invalid

**Solution**:
1. Check if `NEXT_PUBLIC_API_URL` is set:
   ```bash
   kubectl exec -n openmemory deployment/dashboard -- env | grep NEXT_PUBLIC_API_URL
   ```
2. Verify the URL is valid (must be `http://` or `https://`)
3. Add the environment variable to your deployment and restart:
   ```bash
   kubectl set env deployment/dashboard NEXT_PUBLIC_API_URL=https://your-api.com -n openmemory
   kubectl rollout restart deployment/dashboard -n openmemory
   ```

### Dashboard connects to wrong URL

**Symptom**: API requests go to localhost or wrong domain

**Cause**: Environment variable not set or pod not restarted after change

**Solution**:
1. Verify environment variable in pod:
   ```bash
   kubectl get pod -n openmemory -l app=dashboard -o yaml | grep -A 5 "env:"
   ```
2. Restart the deployment:
   ```bash
   kubectl rollout restart deployment/dashboard -n openmemory
   ```
3. Clear browser cache and reload

### API Key not working

**Symptom**: API returns 401 Unauthorized

**Solution**:
1. Verify secret exists:
   ```bash
   kubectl get secret openmemory-secrets -n openmemory -o yaml
   ```
2. Check the key is correct:
   ```bash
   kubectl exec -n openmemory deployment/dashboard -- env | grep NEXT_PUBLIC_API_KEY
   ```
3. Check browser Network tab - API key should be in `x-api-key` header
4. Verify backend is configured to accept this API key

### Race Condition / Config Not Available

**Symptom**: Components can't access config, errors about "must be used within RuntimeConfigProvider"

**Cause**: Component is rendering outside the provider tree

**Solution**: Ensure all components using `useRuntimeConfig()` are children of `RuntimeConfigProvider` in `layout.tsx`

## Migration from Old Approach

If you have an older dashboard using the window.__RUNTIME_CONFIG__ script approach:

1. **Pull latest code** with Context-based runtime config
2. **Rebuild image** (no changes to Dockerfile env vars needed)
3. **Update deployment** to use new image tag
4. **Deploy**:
   ```bash
   kubectl set image deployment/dashboard \
     dashboard=teknologista/openmemory-dashboard:1.3.0 \
     -n openmemory
   ```
5. **Verify**: Check that no `__RUNTIME_PLACEHOLDER__` appears in browser Network tab

### Breaking Changes

- `window.__RUNTIME_CONFIG__` no longer exists - use `useRuntimeConfig()` hook instead
- `getApiUrl()` and `getApiKey()` are deprecated for client-side use
- Static `API_BASE_URL` export removed - use `getApiBaseUrl()` function

## Technical Details

### Why This Approach?

Following [Next.js official documentation](https://nextjs.org/docs/pages/guides/environment-variables#runtime-environment-variables), we use Server Components to read environment variables at request time rather than relying on `NEXT_PUBLIC_` build-time inlining.

**Benefits over build-time approach:**
- No rebuild needed for different environments
- Config changes take effect immediately after pod restart
- Type-safe with React Context
- No race conditions (config available synchronously)

**Why not use `force-dynamic`?**
- Using `cookies()` is more efficient - triggers dynamic rendering only where needed
- Allows static optimization for pages that don't need runtime config
- Recommended approach in Next.js App Router

### Files Removed

In this implementation, we removed:
- `/app/api/runtime-config/route.ts` (script injection endpoint)
- `/app/api/runtime-config/json/route.ts` (JSON API endpoint)

These are no longer needed - config is passed via Server Component props instead.
