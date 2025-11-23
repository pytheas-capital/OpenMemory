#!/bin/bash

set -e

NAMESPACE="openmemory"
SECRET_NAME="basic-auth"
USERNAME="$1"

if [ -z "$USERNAME" ]; then
    echo "Usage: $0 <username>"
    echo ""
    echo "Example: $0 john"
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
echo ""
echo "All users:"
kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" -o jsonpath='{.data.auth}' | base64 -d | cut -d: -f1
