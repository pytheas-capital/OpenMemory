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

# Check if user already exists
info "Checking if user already exists..."
EMAIL_ESCAPED=$(escape_sql "$EMAIL")
USER_EXISTS=$(kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
    "SELECT COUNT(*) FROM \"$OM_PG_SCHEMA\".\"dashboard_users\" WHERE email = '$EMAIL_ESCAPED';")

if [ "$USER_EXISTS" -gt 0 ]; then
    error "User with email $EMAIL already exists"
    exit 1
fi

# Generate strong random password (16 chars: alphanumeric + special)
info "Generating secure password..."
PASSWORD=$(LC_ALL=C tr -dc 'A-Za-z0-9!@#$%^&*()_+-=' < /dev/urandom | head -c 16)

# Hash password using bcrypt (requires Node.js with bcryptjs)
info "Hashing password..."
PASSWORD_HASH=$(node -e "
const bcrypt = require('bcryptjs');
console.log(bcrypt.hashSync('$PASSWORD', 10));
" 2>/dev/null || {
    error "Failed to hash password. Make sure Node.js and bcryptjs are installed."
    echo "You can install bcryptjs with: npm install -g bcryptjs"
    exit 1
})

# Generate timestamps
TIMESTAMP=$(date +%s)000  # Unix timestamp in milliseconds

# Insert user into database
info "Creating user in database..."
NAME_ESCAPED=$(escape_sql "$NAME")
PASSWORD_HASH_ESCAPED=$(escape_sql "$PASSWORD_HASH")
ROLE_ESCAPED=$(escape_sql "$ROLE")
kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
    "INSERT INTO \"$OM_PG_SCHEMA\".\"dashboard_users\"
    (email, name, password_hash, role, active, created_at, updated_at)
    VALUES
    ('$EMAIL_ESCAPED', '$NAME_ESCAPED', '$PASSWORD_HASH_ESCAPED', '$ROLE_ESCAPED', true, $TIMESTAMP, $TIMESTAMP);" > /dev/null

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
