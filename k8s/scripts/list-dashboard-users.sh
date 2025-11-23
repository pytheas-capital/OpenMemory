#!/bin/bash
#
# list-dashboard-users.sh - List all dashboard users
# Usage: ./list-dashboard-users.sh
#
# Displays all dashboard users in a formatted table showing:
# email, name, role, active status, and creation date
#

set -euo pipefail

# Color output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Function to print colored output
error() { echo -e "${RED}ERROR: $1${NC}" >&2; }
success() { echo -e "${GREEN}SUCCESS: $1${NC}"; }
info() { echo -e "${YELLOW}INFO: $1${NC}"; }
header() { echo -e "${CYAN}$1${NC}"; }

# SQL escaping function - escape single quotes by doubling them (PostgreSQL standard)
escape_sql() {
    echo "$1" | sed "s/'/''/g"
}

# Namespace and pod
NAMESPACE="openmemory"
POD_NAME="postgres-0"

info "Retrieving dashboard users..."

# Get database credentials from secret
POSTGRES_USER=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_USER}' | base64 -d)
POSTGRES_PASSWORD=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_PASSWORD}' | base64 -d)
POSTGRES_DB=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_DB}' | base64 -d)

# Get schema from environment or use default
OM_PG_SCHEMA="${OM_PG_SCHEMA:-public}"

# Query users and format output
echo ""
header "Dashboard Users"
echo "================================================================================================================"

kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
    "SELECT
        email,
        COALESCE(name, 'N/A') as name,
        role,
        CASE WHEN active THEN 'Active' ELSE 'Inactive' END as status,
        TO_TIMESTAMP(created_at / 1000) as created
    FROM \"$OM_PG_SCHEMA\".\"dashboard_users\"
    ORDER BY created_at DESC;" 2>/dev/null

echo "================================================================================================================"

# Get count
USER_COUNT=$(kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
    "SELECT COUNT(*) FROM \"$OM_PG_SCHEMA\".\"dashboard_users\";" 2>/dev/null)

echo ""
info "Total users: $USER_COUNT"
echo ""
