#!/bin/bash
#
# delete-dashboard-user.sh - Delete a dashboard user
# Usage: ./delete-dashboard-user.sh <email>
#
# Deletes a user from the dashboard_users table.
# Requires confirmation before deletion.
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
warning() { echo -e "${RED}WARNING: $1${NC}"; }

# SQL escaping function - escape single quotes by doubling them (PostgreSQL standard)
escape_sql() {
    echo "$1" | sed "s/'/''/g"
}

# Check arguments
if [ $# -lt 1 ]; then
    error "Usage: $0 <email>"
    echo "  email: Email address of the user to delete"
    exit 1
fi

EMAIL="$1"

# Namespace and pod
NAMESPACE="openmemory"
POD_NAME="postgres-0"

info "Preparing to delete dashboard user: $EMAIL"

# Get database credentials from secret
info "Retrieving database credentials..."
POSTGRES_USER=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_USER}' | base64 -d)
POSTGRES_PASSWORD=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_PASSWORD}' | base64 -d)
POSTGRES_DB=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_DB}' | base64 -d)

# Get schema from environment or use default
OM_PG_SCHEMA="${OM_PG_SCHEMA:-public}"

# Check if user exists and get details
info "Checking if user exists..."
EMAIL_ESCAPED=$(escape_sql "$EMAIL")
USER_INFO=$(kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
    "SELECT email, name, role, active FROM \"$OM_PG_SCHEMA\".\"dashboard_users\" WHERE email = '$EMAIL_ESCAPED';" 2>/dev/null)

if [ -z "$USER_INFO" ]; then
    error "User with email $EMAIL does not exist"
    exit 1
fi

# Display user info
echo ""
echo "================================================"
echo "User to be deleted:"
echo "================================================"
kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
    "SELECT email, name, role,
    CASE WHEN active THEN 'Active' ELSE 'Inactive' END as status,
    TO_TIMESTAMP(created_at / 1000) as created
    FROM \"$OM_PG_SCHEMA\".\"dashboard_users\"
    WHERE email = '$EMAIL_ESCAPED';" 2>/dev/null
echo "================================================"
echo ""

# Ask for confirmation
warning "This action cannot be undone!"
read -p "Are you sure you want to delete this user? (yes/no): " CONFIRMATION

if [ "$CONFIRMATION" != "yes" ]; then
    info "Deletion cancelled"
    exit 0
fi

# Delete user
info "Deleting user..."
kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
    "DELETE FROM \"$OM_PG_SCHEMA\".\"dashboard_users\" WHERE email = '$EMAIL_ESCAPED';" > /dev/null

if [ $? -eq 0 ]; then
    success "User deleted successfully!"
else
    error "Failed to delete user"
    exit 1
fi
