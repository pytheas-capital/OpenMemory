#!/bin/bash
#
# create-dashboard-user.sh - Create a new dashboard user in PostgreSQL
# Usage: ./create-dashboard-user.sh <email> <name> [role]
#
# Creates a dashboard user with a randomly generated password.
# Password is hashed using bcrypt before storing in the database.
#

set -euo pipefail

# Color output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
error() { echo -e "${RED}ERROR: $1${NC}" >&2; }
success() { echo -e "${GREEN}SUCCESS: $1${NC}"; }
info() { echo -e "${YELLOW}INFO: $1${NC}"; }

# SQL escaping function - escape single quotes by doubling them (PostgreSQL standard)
escape_sql() {
    echo "$1" | sed "s/'/''/g"
}

# Check arguments
if [ $# -lt 2 ]; then
    error "Usage: $0 <email> <name> [role]"
    echo "  email: User's email address (used for login)"
    echo "  name:  User's display name"
    echo "  role:  User role (default: 'user', options: 'admin', 'user')"
    exit 1
fi

EMAIL="$1"
NAME="$2"
ROLE="${3:-user}"

# Validate email format (basic check)
if [[ ! "$EMAIL" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]]; then
    error "Invalid email format: $EMAIL"
    exit 1
fi

# Namespace and pod
NAMESPACE="openmemory"
POD_NAME="postgres-0"

info "Creating dashboard user..."
info "Email: $EMAIL"
info "Name: $NAME"
info "Role: $ROLE"

# Get database credentials from secret
info "Retrieving database credentials..."
POSTGRES_USER=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_USER}' | base64 -d)
POSTGRES_PASSWORD=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_PASSWORD}' | base64 -d)
POSTGRES_DB=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_DB}' | base64 -d)

# Get schema from environment or use default
OM_PG_SCHEMA="${OM_PG_SCHEMA:-public}"

# Check if dashboard_users table exists
info "Checking if dashboard_users table exists..."
TABLE_EXISTS=$(kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
    "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = '$OM_PG_SCHEMA' AND table_name = 'dashboard_users');" 2>&1)

if [ "$TABLE_EXISTS" != "t" ]; then
    error "dashboard_users table does not exist in schema '$OM_PG_SCHEMA'"
    echo ""
    echo "The table should be created automatically when the backend starts."
    echo "Please ensure:"
    echo "  1. The backend has been deployed and started at least once"
    echo "  2. Check backend logs for migration messages: kubectl logs -n $NAMESPACE -l app=backend | grep MIGRATE"
    echo ""
    echo "You can also manually run the migration script:"
    echo "  kubectl exec -n $NAMESPACE <backend-pod> -- node dist/core/migrate.js"
    exit 1
fi

info "Table exists, checking if user already exists..."

# Check if user already exists
# Use PostgreSQL dollar quoting for safe parameter passing
info "Running query: SELECT COUNT(*) FROM \"$OM_PG_SCHEMA\".\"dashboard_users\" WHERE email = \$\$${EMAIL}\$\$"

USER_EXISTS=$(kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
    "SELECT COUNT(*) FROM \"$OM_PG_SCHEMA\".\"dashboard_users\" WHERE email = \$\$${EMAIL}\$\$;" 2>&1)

EXIT_CODE=$?
info "Query exit code: $EXIT_CODE"
info "Query result: $USER_EXISTS"

if [ $EXIT_CODE -ne 0 ]; then
    error "Failed to check if user exists"
    echo "Output: $USER_EXISTS"
    exit 1
fi

if [ "$USER_EXISTS" -gt 0 ]; then
    error "User with email $EMAIL already exists"
    exit 1
fi

# Generate strong random password (16 chars: alphanumeric + special)
info "Generating secure password..."
# Use a more reliable method for password generation
PASSWORD=$(openssl rand -base64 16 | tr -d '/+=' | head -c 16)
if [ -z "$PASSWORD" ]; then
    error "Failed to generate password"
    exit 1
fi
info "Password generated: ${#PASSWORD} characters"

# Hash password using bcrypt (requires Node.js with bcryptjs)
info "Hashing password..."

# Try to find bcryptjs in dashboard node_modules first, then global
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DASHBOARD_DIR="$(cd "$SCRIPT_DIR/../../dashboard" && pwd)"

# Set NODE_PATH to include dashboard node_modules if it exists
if [ -d "$DASHBOARD_DIR/node_modules" ]; then
    export NODE_PATH="$DASHBOARD_DIR/node_modules:${NODE_PATH:-}"
    info "Using bcryptjs from dashboard/node_modules"
fi

# Test if bcryptjs is available
if ! node -e "require('bcryptjs')" 2>/dev/null; then
    error "bcryptjs module not found"
    echo ""
    echo "Please install bcryptjs:"
    echo "  Option 1 (if in repo): cd dashboard && npm install"
    echo "  Option 2 (global):     npm install -g bcryptjs"
    exit 1
fi

# Hash the password
PASSWORD_HASH=$(PASSWORD="$PASSWORD" node -e "
const bcrypt = require('bcryptjs');
const password = process.env.PASSWORD;
if (!password) {
    console.error('ERROR: Password not provided');
    process.exit(1);
}
try {
    const hash = bcrypt.hashSync(password, 10);
    console.log(hash);
} catch (error) {
    console.error('ERROR: Failed to hash password:', error.message);
    process.exit(1);
}
" 2>&1)

# Check if password hash was generated successfully
if [ $? -ne 0 ]; then
    error "Failed to hash password"
    echo "$PASSWORD_HASH"
    exit 1
fi

if [ -z "$PASSWORD_HASH" ] || [ ${#PASSWORD_HASH} -lt 10 ]; then
    error "Invalid password hash generated"
    exit 1
fi

info "Password hashed successfully"

# Generate timestamps
TIMESTAMP=$(date +%s)000  # Unix timestamp in milliseconds

# Insert user into database
info "Creating user in database..."
# Use PostgreSQL dollar quoting for safe parameter passing
kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
    "INSERT INTO \"$OM_PG_SCHEMA\".\"dashboard_users\"
    (email, name, password_hash, role, active, created_at, updated_at)
    VALUES
    (\$\$${EMAIL}\$\$, \$\$${NAME}\$\$, \$\$${PASSWORD_HASH}\$\$, \$\$${ROLE}\$\$, true, $TIMESTAMP, $TIMESTAMP);" > /dev/null

if [ $? -eq 0 ]; then
    success "Dashboard user created successfully!"
    echo ""
    echo "================================================"
    echo "User Details:"
    echo "================================================"
    echo "Email:    $EMAIL"
    echo "Name:     $NAME"
    echo "Role:     $ROLE"
    echo "Password: $PASSWORD"
    echo "================================================"
    echo ""
    info "IMPORTANT: Save this password securely. It cannot be retrieved later."
    info "The user should change this password after first login."
else
    error "Failed to create user"
    exit 1
fi
