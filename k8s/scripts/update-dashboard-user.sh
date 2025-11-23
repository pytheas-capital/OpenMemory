#!/bin/bash
#
# update-dashboard-user.sh - Update dashboard user settings
# Usage: ./update-dashboard-user.sh <email> [--reset-password|--deactivate|--activate|--set-role <role>]
#
# Operations:
#   --reset-password : Generate and set a new random password
#   --deactivate     : Disable the user account
#   --activate       : Enable the user account
#   --set-role <role>: Change user role (admin, user)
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
    error "Usage: $0 <email> [--reset-password|--deactivate|--activate|--set-role <role>]"
    echo ""
    echo "Operations:"
    echo "  --reset-password  Generate and set a new random password"
    echo "  --deactivate      Disable the user account"
    echo "  --activate        Enable the user account"
    echo "  --set-role <role> Change user role (admin, user)"
    exit 1
fi

EMAIL="$1"
OPERATION="$2"

# Namespace and pod
NAMESPACE="openmemory"
POD_NAME="postgres-0"

info "Updating dashboard user: $EMAIL"

# Get database credentials from secret
info "Retrieving database credentials..."
POSTGRES_USER=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_USER}' | base64 -d)
POSTGRES_PASSWORD=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_PASSWORD}' | base64 -d)
POSTGRES_DB=$(kubectl get secret openmemory-secrets -n "$NAMESPACE" -o jsonpath='{.data.POSTGRES_DB}' | base64 -d)

# Get schema from environment or use default
OM_PG_SCHEMA="${OM_PG_SCHEMA:-public}"

# Check if user exists
info "Checking if user exists..."
EMAIL_ESCAPED=$(escape_sql "$EMAIL")
USER_EXISTS=$(kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
    env PGPASSWORD="$POSTGRES_PASSWORD" \
    psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
    "SELECT COUNT(*) FROM \"$OM_PG_SCHEMA\".\"dashboard_users\" WHERE email = '$EMAIL_ESCAPED';")

if [ "$USER_EXISTS" -eq 0 ]; then
    error "User with email $EMAIL does not exist"
    exit 1
fi

# Generate timestamp for updated_at
TIMESTAMP=$(date +%s)000  # Unix timestamp in milliseconds

# Perform operation
case "$OPERATION" in
    --reset-password)
        info "Resetting password..."

        # Generate strong random password
        PASSWORD=$(LC_ALL=C tr -dc 'A-Za-z0-9!@#$%^&*()_+-=' < /dev/urandom | head -c 16)

        # Hash password using bcrypt
        PASSWORD_HASH=$(node -e "
const bcrypt = require('bcryptjs');
console.log(bcrypt.hashSync('$PASSWORD', 10));
" 2>/dev/null || {
            error "Failed to hash password. Make sure Node.js and bcryptjs are installed."
            exit 1
        })

        # Update password in database
        PASSWORD_HASH_ESCAPED=$(escape_sql "$PASSWORD_HASH")
        kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
            env PGPASSWORD="$POSTGRES_PASSWORD" \
            psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
            "UPDATE \"$OM_PG_SCHEMA\".\"dashboard_users\"
            SET password_hash = '$PASSWORD_HASH_ESCAPED', updated_at = $TIMESTAMP
            WHERE email = '$EMAIL_ESCAPED';" > /dev/null

        if [ $? -eq 0 ]; then
            success "Password reset successfully!"
            echo ""
            echo "================================================"
            echo "New Password: $PASSWORD"
            echo "================================================"
            echo ""
            info "IMPORTANT: Save this password securely. It cannot be retrieved later."
        else
            error "Failed to reset password"
            exit 1
        fi
        ;;

    --deactivate)
        info "Deactivating user account..."

        kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
            env PGPASSWORD="$POSTGRES_PASSWORD" \
            psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
            "UPDATE \"$OM_PG_SCHEMA\".\"dashboard_users\"
            SET active = false, updated_at = $TIMESTAMP
            WHERE email = '$EMAIL_ESCAPED';" > /dev/null

        if [ $? -eq 0 ]; then
            success "User account deactivated successfully!"
        else
            error "Failed to deactivate user"
            exit 1
        fi
        ;;

    --activate)
        info "Activating user account..."

        kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
            env PGPASSWORD="$POSTGRES_PASSWORD" \
            psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
            "UPDATE \"$OM_PG_SCHEMA\".\"dashboard_users\"
            SET active = true, updated_at = $TIMESTAMP
            WHERE email = '$EMAIL_ESCAPED';" > /dev/null

        if [ $? -eq 0 ]; then
            success "User account activated successfully!"
        else
            error "Failed to activate user"
            exit 1
        fi
        ;;

    --set-role)
        if [ $# -lt 3 ]; then
            error "Role argument required for --set-role"
            echo "Usage: $0 <email> --set-role <role>"
            exit 1
        fi

        NEW_ROLE="$3"

        # Validate role
        if [[ ! "$NEW_ROLE" =~ ^(admin|user)$ ]]; then
            error "Invalid role: $NEW_ROLE. Must be 'admin' or 'user'"
            exit 1
        fi

        info "Setting user role to: $NEW_ROLE"

        NEW_ROLE_ESCAPED=$(escape_sql "$NEW_ROLE")
        kubectl exec -n "$NAMESPACE" "$POD_NAME" -- \
            env PGPASSWORD="$POSTGRES_PASSWORD" \
            psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
            "UPDATE \"$OM_PG_SCHEMA\".\"dashboard_users\"
            SET role = '$NEW_ROLE_ESCAPED', updated_at = $TIMESTAMP
            WHERE email = '$EMAIL_ESCAPED';" > /dev/null

        if [ $? -eq 0 ]; then
            success "User role updated to '$NEW_ROLE' successfully!"
        else
            error "Failed to update user role"
            exit 1
        fi
        ;;

    *)
        error "Invalid operation: $OPERATION"
        echo "Valid operations: --reset-password, --deactivate, --activate, --set-role <role>"
        exit 1
        ;;
esac
