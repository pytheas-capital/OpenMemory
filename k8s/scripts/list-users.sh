#!/bin/bash

NAMESPACE="openmemory"
SECRET_NAME="basic-auth"

echo "Users configured for Basic Auth in namespace '$NAMESPACE':"
echo ""

if ! kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" &> /dev/null; then
    echo "❌ Secret '$SECRET_NAME' not found in namespace '$NAMESPACE'"
    echo ""
    echo "Create the secret first:"
    echo "  ./scripts/create-basic-auth.sh"
    exit 1
fi

kubectl get secret "$SECRET_NAME" -n "$NAMESPACE" -o jsonpath='{.data.auth}' \
    | base64 -d \
    | cut -d: -f1 \
    | nl

echo ""
