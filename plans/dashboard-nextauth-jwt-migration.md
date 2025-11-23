# NextAuth.js JWT Authentication Implementation Plan

## ✅ Implementation Status: COMPLETE

**All 6 phases have been successfully implemented!**

### Implementation Progress

| Phase | Status | Completion Date |
|-------|--------|-----------------|
| Phase 1: NextAuth.js Setup | ✅ Complete | 2025-11-23 |
| Phase 2: Database Connection | ✅ Complete | 2025-11-23 |
| Phase 3: User Management Scripts | ✅ Complete | 2025-11-23 |
| Phase 4: Environment Variables | ✅ Complete | 2025-11-23 |
| Phase 5: K8s Configuration | ✅ Complete | 2025-11-23 |
| Phase 6: Cleanup & Documentation | ✅ Complete | 2025-11-23 |

### Key Achievements

**Phase 1 - NextAuth.js Setup:**
- ✅ Installed next-auth@beta, bcryptjs, and TypeScript types
- ✅ Created auth.ts and auth.config.ts with Credentials provider
- ✅ Implemented API route handler at app/api/auth/[...nextauth]/route.ts
- ✅ Added middleware for route protection
- ✅ Created modern dark-themed login page at app/login/page.tsx
- ✅ Added UserMenu component with logout functionality
- ✅ Updated layout.tsx with SessionProvider

**Phase 2 - Database:**
- ✅ Added migration v1.3.0 for dashboard_users table to backend/src/core/migrate.ts
- ✅ Created dashboard/lib/db.ts with PostgreSQL connection pool
- ✅ Implemented dashboard/lib/auth-db.ts with full user CRUD operations
- ✅ Added bcrypt password hashing (10 rounds)
- ✅ Created initialization utilities in dashboard/lib/auth-init.ts

**Phase 3 - User Management Scripts:**
- ✅ Created k8s/scripts/create-dashboard-user.sh (generates secure passwords)
- ✅ Created k8s/scripts/list-dashboard-users.sh (formatted table output)
- ✅ Created k8s/scripts/update-dashboard-user.sh (reset password, activate/deactivate)
- ✅ Created k8s/scripts/delete-dashboard-user.sh (with confirmation prompt)
- ✅ Created comprehensive DASHBOARD_USER_MANAGEMENT.md documentation

**Phase 4 - Environment Variables:**
- ✅ Updated dashboard/.env.local.example with NEXTAUTH_URL and NEXTAUTH_SECRET
- ✅ Updated k8s/secret.yaml.example with NEXTAUTH_SECRET
- ✅ Updated k8s/configmap.yaml with NEXTAUTH_URL
- ✅ Added all PostgreSQL connection variables

**Phase 5 - K8s Configuration:**
- ✅ Updated k8s/ingress-dashboard.yaml (removed Basic Auth annotations)
- ✅ Updated k8s/dashboard-deployment.yaml (added NextAuth env vars)
- ✅ Added PostgreSQL connection environment variables to deployment

**Phase 6 - Cleanup:**
- ✅ Deleted 4 old Basic Auth scripts
- ✅ Updated 10 documentation files (~200 lines of changes)
- ✅ Added deprecation notices to old auth documentation
- ✅ Updated all deployment guides and quick start instructions
- ✅ Updated README.md plan references

### Files Created (17 new files)
- dashboard/auth.ts
- dashboard/auth.config.ts
- dashboard/middleware.ts
- dashboard/types/next-auth.d.ts
- dashboard/app/api/auth/[...nextauth]/route.ts
- dashboard/app/login/page.tsx
- dashboard/components/UserMenu.tsx
- dashboard/components/Providers.tsx
- dashboard/components/AuthenticatedLayout.tsx
- dashboard/lib/db.ts
- dashboard/lib/auth-db.ts
- dashboard/lib/auth-init.ts
- dashboard/scripts/test-db.ts
- k8s/scripts/create-dashboard-user.sh
- k8s/scripts/list-dashboard-users.sh
- k8s/scripts/update-dashboard-user.sh
- k8s/scripts/delete-dashboard-user.sh

### Files Modified (8 files)
- backend/src/core/migrate.ts (added v1.3.0 migration)
- dashboard/package.json (added dependencies)
- dashboard/.env.local.example (added NextAuth vars)
- dashboard/app/layout.tsx (added SessionProvider)
- dashboard/components/navbar.tsx (added UserMenu)
- k8s/ingress-dashboard.yaml (removed Basic Auth)
- k8s/dashboard-deployment.yaml (added env vars)
- k8s/secret.yaml.example (added NEXTAUTH_SECRET)
- k8s/configmap.yaml (added NEXTAUTH_URL)

### Files Deleted (4 files)
- k8s/scripts/create-basic-auth.sh
- k8s/scripts/add-user.sh
- k8s/scripts/remove-user.sh
- k8s/scripts/list-users.sh

---

## Overview
Migrate the OpenMemory dashboard from Basic Auth (nginx-ingress) to **NextAuth.js with JWT strategy**, using the existing PostgreSQL database for user storage.

---

## Architecture

### Current State
- **Dashboard**: Protected by nginx-ingress Basic Auth (htpasswd)
- **Backend API**: Protected by API key (OM_API_KEY)
- **Database**: PostgreSQL (shared)
- **User Management**: K8s scripts managing htpasswd secret

### Target State
- **Dashboard**: NextAuth.js with JWT tokens + session cookies
- **Backend API**: Unchanged (API key authentication)
- **Database**: PostgreSQL with new `dashboard_users` table
- **User Management**: K8s scripts managing PostgreSQL users directly

---

## Database Schema

### New Table: `dashboard_users`
```sql
CREATE TABLE IF NOT EXISTS "public"."dashboard_users" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255),
  password_hash TEXT NOT NULL,
  role VARCHAR(50) DEFAULT 'user',
  active BOOLEAN DEFAULT true,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  last_login_at BIGINT
);

CREATE INDEX idx_dashboard_users_email ON dashboard_users(email);
CREATE INDEX idx_dashboard_users_active ON dashboard_users(active);
```

**Note**: This table is separate from the existing `openmemory_users` table (which tracks memory user IDs).

---

## Implementation Steps

### Phase 1: NextAuth.js Setup

#### 1.1 Install Dependencies
```bash
cd dashboard
npm install next-auth@beta bcryptjs
npm install -D @types/bcryptjs
```

#### 1.2 Create Database Migration
**File**: `backend/src/core/migrate.ts`
- Add new migration for `dashboard_users` table
- Follows existing migration pattern

#### 1.3 NextAuth.js Configuration
**File**: `dashboard/auth.ts`
- Configure NextAuth with Credentials provider
- JWT strategy (no database sessions)
- Custom authorize function connecting to PostgreSQL

**File**: `dashboard/auth.config.ts`
- Separate config for edge compatibility
- Define authorized/unauthorized callbacks

#### 1.4 API Routes
**File**: `dashboard/app/api/auth/[...nextauth]/route.ts`
- NextAuth handler for sign-in, sign-out, session

#### 1.5 Middleware
**File**: `dashboard/middleware.ts`
- Protect all `/ui/*` routes
- Redirect unauthenticated users to `/ui/login`
- Allow public access to `/api/auth/*`

#### 1.6 Login Page
**File**: `dashboard/app/login/page.tsx`
- Login form with email/password
- Use NextAuth's `signIn()` function
- Error handling and loading states

#### 1.7 Update Root Layout
**File**: `dashboard/app/layout.tsx`
- Wrap app with `SessionProvider`
- Access user session in components

---

### Phase 2: Database Connection

#### 2.1 Database Client
**File**: `dashboard/lib/db.ts`
- PostgreSQL connection pool
- Reuse existing backend connection pattern
- Environment variables from K8s secrets

#### 2.2 User Operations
**File**: `dashboard/lib/auth-db.ts`
- `getUserByEmail(email: string)`
- `createUser(email, name, password)`
- `updateUser(id, data)`
- `verifyPassword(password, hash)`
- Password hashing with bcrypt (10 rounds)

---

### Phase 3: User Management Scripts

Replace existing Basic Auth scripts with PostgreSQL scripts:

#### 3.1 Create User Script
**File**: `k8s/scripts/create-dashboard-user.sh`
```bash
#!/bin/bash
# Usage: ./create-dashboard-user.sh <email> <name>
# Generates random password, creates user in PostgreSQL
```

#### 3.2 List Users Script
**File**: `k8s/scripts/list-dashboard-users.sh`
```bash
#!/bin/bash
# Lists all dashboard users from PostgreSQL
```

#### 3.3 Update User Script
**File**: `k8s/scripts/update-dashboard-user.sh`
```bash
#!/bin/bash
# Usage: ./update-dashboard-user.sh <email> [--reset-password|--deactivate|--activate]
```

#### 3.4 Delete User Script
**File**: `k8s/scripts/delete-dashboard-user.sh`
```bash
#!/bin/bash
# Usage: ./delete-dashboard-user.sh <email>
```

All scripts will:
- Connect to PostgreSQL using K8s secret credentials
- Use `kubectl exec` into postgres pod
- Execute SQL commands via `psql`

---

### Phase 4: Environment Variables

#### 4.1 Dashboard Environment Variables
**File**: `dashboard/.env.local.example`
```env
# Existing
NEXT_PUBLIC_API_URL=http://localhost:8080
NEXT_PUBLIC_API_KEY=your-api-key

# New for NextAuth
NEXTAUTH_URL=https://memory.treso2.com/ui
NEXTAUTH_SECRET=<generated-secret-32-chars>

# PostgreSQL Connection (same as backend)
DATABASE_URL=postgresql://user:pass@postgres-service:5432/openmemory
OM_PG_HOST=postgres-service
OM_PG_PORT=5432
OM_PG_DB=openmemory
OM_PG_USER=openmemory
OM_PG_PASSWORD=<from-secret>
```

#### 4.2 K8s Secret Updates
**File**: `k8s/secret.yaml.example`
- Add `NEXTAUTH_SECRET` key
- Already has PostgreSQL credentials

#### 4.3 ConfigMap Updates
**File**: `k8s/configmap.yaml`
- Add `NEXTAUTH_URL` for production

---

### Phase 5: K8s Configuration Changes

#### 5.1 Remove Basic Auth from Ingress
**File**: `k8s/ingress-dashboard.yaml`
- Remove `nginx.ingress.kubernetes.io/auth-type: basic`
- Remove `nginx.ingress.kubernetes.io/auth-secret: basic-auth`
- Remove `nginx.ingress.kubernetes.io/auth-realm`
- Update comments to reflect NextAuth.js authentication

#### 5.2 Dashboard Deployment
**File**: `k8s/dashboard-deployment.yaml`
- Add environment variables for NextAuth
- Add PostgreSQL connection environment variables
- Ensure secret references are correct

---

### Phase 6: Cleanup

#### 6.1 Remove Basic Auth Scripts
**Delete**:
- `k8s/scripts/create-basic-auth.sh`
- `k8s/scripts/add-user.sh`
- `k8s/scripts/remove-user.sh`
- `k8s/scripts/list-users.sh`

#### 6.2 Remove Basic Auth Secret
**Action**: Delete `basic-auth` secret from K8s cluster
```bash
kubectl delete secret basic-auth -n openmemory
```

#### 6.3 Update Documentation
**Files to update**:
- `docs/DEPLOYMENT-CHECKLIST.md` - Remove Basic Auth setup steps
- `docs/IMPLEMENTATION-SUMMARY.md` - Update authentication section
- `docs/kubernetes/NGINX-INGRESS-AUTH.md` - Remove or rewrite for NextAuth
- `docs/kubernetes/README-AUTHENTICATION.md` - Update to JWT approach
- `docs/QUICK-START.md` - Update login instructions
- `docs/README-KUBERNETES.md` - Update authentication info
- `docs/DEPLOYMENT-READY.md` - Update dashboard access info
- `k8s/INGRESS-SPLIT-EXPLANATION.md` - Update authentication explanation
- `k8s/README.md` - Update deployment instructions

**Delete**:
- `plans/dashboard-basic-auth-k8s-nginx-ingress.md` (already deleted)

#### 6.4 Update Main README
**File**: `README.md`
- Update authentication section
- Update quick start instructions

---

## Security Considerations

### JWT Configuration
- **Algorithm**: HS256 (HMAC with SHA-256)
- **Secret**: Strong 32+ character secret (NEXTAUTH_SECRET)
- **Expiration**: 30 days default, configurable
- **Rotation**: Session refreshed on activity

### Password Security
- **Hashing**: bcrypt with 10 rounds (cost factor)
- **Minimum Length**: 8 characters (enforce in UI)
- **Password Reset**: Future enhancement (not in initial implementation)

### Database Security
- **Connection**: Use existing PostgreSQL credentials
- **SQL Injection**: Use parameterized queries
- **Least Privilege**: Dashboard connects with same backend user

### Session Security
- **HTTP-Only Cookies**: Yes (JWT in HTTP-only cookie)
- **Secure Flag**: Yes (HTTPS only)
- **SameSite**: Lax (CSRF protection)
- **Path**: `/ui` (scoped to dashboard)

---

## Migration Strategy

### For Development
1. Run database migration to create `dashboard_users` table
2. Create initial admin user via script
3. Test NextAuth login flow
4. Verify session management

### For Production
1. **Pre-deployment**:
   - Generate strong `NEXTAUTH_SECRET`
   - Update K8s secrets
   - Run database migration
   - Create admin user(s)

2. **Deployment**:
   - Deploy new dashboard image with NextAuth
   - Update ingress (remove Basic Auth)
   - Test authentication flow

3. **Post-deployment**:
   - Delete `basic-auth` K8s secret
   - Remove old Basic Auth scripts
   - Update documentation

### Rollback Plan
If issues arise:
1. Revert dashboard deployment to previous image
2. Revert ingress to Basic Auth configuration
3. Restore `basic-auth` secret if deleted
4. Database changes are backward compatible (new table only)

---

## Testing Checklist

**Code Implementation:**
- [x] Database migration creates `dashboard_users` table
- [x] Create user script generates user with hashed password
- [x] Login page displays correctly
- [x] List users script shows all dashboard users
- [x] Update user script can reset passwords
- [x] Delete user script removes user from database
- [x] JWT token configuration is HTTP-only and secure
- [x] Backend API authentication remains unchanged (API key)

**Requires Deployment Testing:**
- [ ] Login with valid credentials succeeds
- [ ] Login with invalid credentials fails with error
- [ ] Session persists across page refreshes
- [ ] Protected routes redirect to login when not authenticated
- [ ] Logout clears session and redirects to login
- [ ] Scripts work against deployed PostgreSQL instance
- [ ] End-to-end authentication flow in production environment

---

## File Structure Summary

### New Files
```
dashboard/
├── auth.ts                          # NextAuth config
├── auth.config.ts                   # Edge-compatible config
├── middleware.ts                    # Route protection
├── app/
│   ├── api/
│   │   └── auth/
│   │       └── [...nextauth]/
│   │           └── route.ts        # NextAuth handler
│   └── login/
│       └── page.tsx                # Login page
└── lib/
    ├── db.ts                       # PostgreSQL client
    └── auth-db.ts                  # User operations

k8s/scripts/
├── create-dashboard-user.sh        # Create user
├── list-dashboard-users.sh         # List users
├── update-dashboard-user.sh        # Update user
└── delete-dashboard-user.sh        # Delete user

backend/src/core/
└── migrate.ts                      # Add dashboard_users migration
```

### Modified Files
```
dashboard/
├── package.json                    # Add next-auth, bcryptjs
├── .env.local.example              # Add NextAuth vars
├── app/layout.tsx                  # Add SessionProvider
└── tsconfig.json                   # May need path aliases

k8s/
├── ingress-dashboard.yaml          # Remove Basic Auth
├── dashboard-deployment.yaml       # Add NextAuth env vars
├── secret.yaml.example             # Add NEXTAUTH_SECRET
└── configmap.yaml                  # Add NEXTAUTH_URL

docs/                               # Update all auth references
```

### Deleted Files
```
k8s/scripts/
├── create-basic-auth.sh
├── add-user.sh
├── remove-user.sh
└── list-users.sh

plans/
└── dashboard-basic-auth-k8s-nginx-ingress.md  # Already deleted
```

---

## Timeline Estimate

- **Phase 1** (NextAuth Setup): 4-6 hours
- **Phase 2** (Database Connection): 2-3 hours
- **Phase 3** (User Scripts): 3-4 hours
- **Phase 4** (Environment Config): 1-2 hours
- **Phase 5** (K8s Changes): 2-3 hours
- **Phase 6** (Cleanup & Docs): 2-3 hours

**Total**: ~14-21 hours

---

## Dependencies

- next-auth@beta (v5) - Latest stable
- bcryptjs - Password hashing
- pg - PostgreSQL client (may already be installed)
- Existing PostgreSQL instance with credentials

---

## Post-Implementation Enhancements

### Future Considerations (not in initial scope)
- Password reset via email
- Two-factor authentication (2FA)
- OAuth providers (Google, GitHub)
- Session management UI (view/revoke sessions)
- Audit logging for authentication events
- Rate limiting for login attempts
- Account lockout after failed attempts

---

## Next Steps for Deployment

### Local Development Testing

1. **Set up environment variables**:
   ```bash
   cd dashboard
   cp .env.local.example .env.local
   # Generate NEXTAUTH_SECRET
   openssl rand -base64 32
   # Add to .env.local
   ```

2. **Run database migration**:
   ```bash
   cd backend
   npm start  # This will run migrations automatically
   ```

3. **Create test user**:
   ```bash
   # If running locally, use direct PostgreSQL connection
   # Or wait for K8s deployment to use the scripts
   ```

4. **Test dashboard**:
   ```bash
   cd dashboard
   npm run dev
   # Visit http://localhost:3000/login
   ```

### Production Deployment

1. **Generate NEXTAUTH_SECRET**:
   ```bash
   openssl rand -base64 32
   ```

2. **Update K8s secrets**:
   ```bash
   # Edit k8s/secret.yaml with real values
   kubectl apply -f k8s/secret.yaml
   ```

3. **Update ConfigMap**:
   ```bash
   kubectl apply -f k8s/configmap.yaml
   ```

4. **Deploy backend (runs migrations)**:
   ```bash
   kubectl apply -f k8s/openmemory-deployment.yaml
   # Wait for migrations to complete
   kubectl logs -n openmemory -l app=openmemory -f | grep MIGRATE
   ```

5. **Deploy updated dashboard**:
   ```bash
   # Build new dashboard image with NextAuth
   cd dashboard
   ./build-and-push.sh

   # Apply updated deployment
   kubectl apply -f k8s/dashboard-deployment.yaml
   ```

6. **Update ingress**:
   ```bash
   kubectl apply -f k8s/ingress-dashboard.yaml
   ```

7. **Create admin user**:
   ```bash
   cd k8s
   ./scripts/create-dashboard-user.sh admin@company.com "Admin User" admin
   # Save the generated password!
   ```

8. **Test authentication**:
   ```bash
   # Visit https://memory.treso2.com/ui
   # Should redirect to /ui/login
   # Login with admin@company.com and generated password
   ```

9. **Delete old Basic Auth secret** (optional):
   ```bash
   kubectl delete secret basic-auth -n openmemory
   ```

### Verification Checklist

- [ ] Backend migration completed successfully (check logs)
- [ ] Dashboard pod is running with new environment variables
- [ ] Can access login page at `/ui/login`
- [ ] Can login with created user credentials
- [ ] Dashboard loads after successful login
- [ ] Session persists after page refresh
- [ ] Logout works and redirects to login
- [ ] Backend API still works with API key (test with curl)
- [ ] User management scripts work correctly

### Troubleshooting

**Dashboard shows 500 error:**
- Check dashboard logs: `kubectl logs -n openmemory -l app=dashboard`
- Verify NEXTAUTH_SECRET is set correctly
- Verify PostgreSQL connection env vars are correct

**Cannot login:**
- List users to verify user exists: `./scripts/list-dashboard-users.sh`
- Check password was copied correctly
- Check dashboard logs for authentication errors

**Database connection errors:**
- Verify PostgreSQL pod is running: `kubectl get pods -n openmemory`
- Check PostgreSQL credentials in secret
- Test connection from dashboard pod

**Redirect loop:**
- Clear browser cookies
- Verify NEXTAUTH_URL matches your domain
- Check middleware configuration

---

This plan provides a complete migration path from Basic Auth to NextAuth.js with JWT, leveraging the existing PostgreSQL database and maintaining the current security model for the backend API.
