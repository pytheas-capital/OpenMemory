# Dashboard User Management Scripts

PostgreSQL-based user management scripts for the OpenMemory dashboard (NextAuth.js JWT authentication).

## Prerequisites

1. **kubectl**: Configured with access to the `openmemory` namespace
2. **Node.js**: Required for bcrypt password hashing
3. **bcryptjs**: Install globally with `npm install -g bcryptjs`
4. **PostgreSQL**: Running in K8s as `postgres-0` StatefulSet

## Environment Variables

- `OM_PG_SCHEMA`: PostgreSQL schema name (default: `public`)

## Scripts

### 1. create-dashboard-user.sh

Creates a new dashboard user with a randomly generated secure password.

**Usage:**
```bash
./create-dashboard-user.sh <email> <name> [role]
```

**Arguments:**
- `email`: User's email address (used for login)
- `name`: User's display name
- `role`: User role - optional, default: `user` (options: `admin`, `user`)

**Example:**
```bash
./create-dashboard-user.sh john@example.com "John Doe" admin
```

**Output:**
- Displays the generated password (save it securely!)
- User should change password after first login

**Features:**
- Generates 16-character random password with special characters
- Hashes password using bcrypt (10 rounds)
- Validates email format
- Checks for duplicate users
- Sets timestamps automatically

---

### 2. list-dashboard-users.sh

Lists all dashboard users in a formatted table.

**Usage:**
```bash
./list-dashboard-users.sh
```

**Output:**
- Email address
- Display name
- Role (admin/user)
- Active/Inactive status
- Creation date
- Total user count

**Example:**
```bash
./list-dashboard-users.sh
```

---

### 3. update-dashboard-user.sh

Updates dashboard user settings with various operations.

**Usage:**
```bash
./update-dashboard-user.sh <email> [operation]
```

**Operations:**

1. **Reset Password:**
   ```bash
   ./update-dashboard-user.sh user@example.com --reset-password
   ```
   - Generates new random password
   - Displays the new password

2. **Deactivate Account:**
   ```bash
   ./update-dashboard-user.sh user@example.com --deactivate
   ```
   - Sets `active = false`
   - User cannot log in

3. **Activate Account:**
   ```bash
   ./update-dashboard-user.sh user@example.com --activate
   ```
   - Sets `active = true`
   - User can log in

4. **Change Role:**
   ```bash
   ./update-dashboard-user.sh user@example.com --set-role admin
   ```
   - Valid roles: `admin`, `user`

**Features:**
- Updates `updated_at` timestamp automatically
- Validates user existence before updating
- Validates role values

---

### 4. delete-dashboard-user.sh

Deletes a dashboard user from the database.

**Usage:**
```bash
./delete-dashboard-user.sh <email>
```

**Arguments:**
- `email`: Email address of the user to delete

**Example:**
```bash
./delete-dashboard-user.sh user@example.com
```

**Safety Features:**
- Displays user details before deletion
- Requires explicit `yes` confirmation
- Cannot be undone

---

## Database Schema

The scripts manage the `dashboard_users` table:

```sql
CREATE TABLE dashboard_users (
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
```

## Security Notes

1. **Password Storage**: All passwords are hashed using bcrypt (10 rounds) before storage
2. **Generated Passwords**: 16 characters with alphanumeric + special characters
3. **Password Display**: Only shown once at creation/reset - cannot be retrieved later
4. **Database Access**: Uses Kubernetes secrets for PostgreSQL credentials
5. **SQL Injection Protection**: Uses parameterized queries where possible

## Troubleshooting

### bcryptjs not found
```bash
npm install -g bcryptjs
```

### kubectl connection errors
Verify namespace and pod:
```bash
kubectl get pods -n openmemory
kubectl get secret openmemory-secrets -n openmemory
```

### Schema not found
Set the schema environment variable:
```bash
export OM_PG_SCHEMA=your_schema_name
./create-dashboard-user.sh user@example.com "User Name"
```

### User already exists
Use `update-dashboard-user.sh` to modify existing users instead.

## Migration from Basic Auth

If migrating from nginx Basic Auth (htpasswd):

1. Create users in PostgreSQL using `create-dashboard-user.sh`
2. Update K8s ingress to remove Basic Auth annotations
3. Deploy dashboard with NextAuth.js enabled
4. Remove old htpasswd scripts and secrets

**Old scripts (deprecated):**
- `create-basic-auth.sh`
- `add-user.sh`
- `remove-user.sh`
- `list-users.sh`

## Examples

### Create admin user
```bash
./create-dashboard-user.sh admin@company.com "Admin User" admin
# Save the displayed password
```

### List all users
```bash
./list-dashboard-users.sh
```

### Reset forgotten password
```bash
./update-dashboard-user.sh user@company.com --reset-password
# Send new password to user
```

### Deactivate former employee
```bash
./update-dashboard-user.sh former@company.com --deactivate
```

### Delete test user
```bash
./delete-dashboard-user.sh test@company.com
# Type 'yes' to confirm
```

### Promote user to admin
```bash
./update-dashboard-user.sh user@company.com --set-role admin
```

## Integration with NextAuth.js

These scripts manage users for the NextAuth.js Credentials provider configured in the dashboard. The authentication flow:

1. User submits email/password via login form
2. NextAuth.js validates credentials against `dashboard_users` table
3. bcrypt verifies password hash
4. JWT token issued with user ID, email, role
5. Subsequent requests validated via JWT

See `dashboard/src/app/api/auth/[...nextauth]/route.ts` for implementation details.
