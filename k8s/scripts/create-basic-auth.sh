#!/bin/bash

set -e

NAMESPACE="openmemory"
SECRET_NAME="basic-auth"
USERNAME="${1:-admin}"

echo "Creating Basic Auth secret for Kubernetes nginx-ingress..."
echo "Namespace: $NAMESPACE"
echo "Username: $USERNAME"
echo ""

# Check if htpasswd is installed
if ! command -v htpasswd &> /dev/null; then
    echo "Error: htpasswd is not installed"
    echo ""
    echo "Install with:"
    echo "  Ubuntu/Debian: sudo apt-get install apache2-utils"
    echo "  macOS: brew install httpd"
    echo "  Alpine: apk add apache2-utils"
    exit 1
fi

# Check if kubectl is installed
if ! command -v kubectl &> /dev/null; then
    echo "Error: kubectl is not installed"
    exit 1
fi

# Create temporary auth file
TEMP_FILE=$(mktemp)
trap "rm -f $TEMP_FILE" EXIT

# Prompt for password
echo "Enter password for user '$USERNAME':"
htpasswd -c "$TEMP_FILE" "$USERNAME"

# Add more users if needed
echo ""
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
echo "✅ Basic Auth secret '$SECRET_NAME' created successfully in namespace '$NAMESPACE'!"
echo ""
echo "Next steps:"
echo "  1. Apply the ingress configuration:"
echo "     kubectl apply -f k8s/ingress.yaml"
echo ""
echo "  2. Access the dashboard:"
echo "     https://memory.treso2.com/ui"
echo ""
echo "To verify the secret:"
echo "  kubectl get secret $SECRET_NAME -n $NAMESPACE"
echo ""
echo "To view users:"
echo "  kubectl get secret $SECRET_NAME -n $NAMESPACE -o jsonpath='{.data.auth}' | base64 -d"
