#!/bin/bash
set -e

# Build and push OpenMemory Dashboard Docker image for multi-architecture
# Usage: ./build-and-push.sh [version] [--no-push]

VERSION=${1:-1.2.0}
PUSH_FLAG="--push"

# Check for --no-push flag
if [[ "$*" == *"--no-push"* ]]; then
  PUSH_FLAG=""
  echo "⚠️  Running in build-only mode (no push)"
fi

IMAGE_NAME="teknologista/openmemory-dashboard"
TAG="${IMAGE_NAME}:${VERSION}"
LATEST_TAG="${IMAGE_NAME}:latest"

echo "🏗️  Building multi-arch dashboard image: ${TAG}"
echo "🏗️  Platforms: linux/amd64, linux/arm64"
echo "📍 API URL: https://memory.treso2.com"
echo ""

# Ensure buildx builder exists and is active
if ! docker buildx ls | grep -q multiarch; then
  echo "📦 Creating buildx builder instance..."
  docker buildx create --name multiarch --use
  docker buildx inspect --bootstrap
else
  echo "📦 Using existing buildx builder..."
  docker buildx use multiarch
fi

echo ""
if [[ -z "$PUSH_FLAG" ]]; then
  echo "🔨 Building locally (no push)..."
  read -p "Press Enter to continue, or Ctrl+C to cancel..."
else
  echo "🚀 Build and push to Docker Hub?"
  read -p "Press Enter to continue, or Ctrl+C to cancel..."
fi

# Build (and optionally push) with buildx for multi-architecture
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  --build-arg NEXT_PUBLIC_API_URL=https://memory.treso2.com \
  --tag "${TAG}" \
  --tag "${LATEST_TAG}" \
  --file Dockerfile \
  ${PUSH_FLAG} \
  .

echo ""
if [[ -z "$PUSH_FLAG" ]]; then
  echo "✅ Build complete!"
  echo ""
  echo "📦 Image: ${TAG}"
  echo ""
  echo "Note: Images are built but not pushed. To push manually:"
  echo "  docker buildx build --platform linux/amd64,linux/arm64 --tag ${TAG} --push ."
else
  echo "✅ Build and push complete!"
  echo ""
  echo "📦 Image: ${TAG}"
  echo ""
  echo "To deploy to Kubernetes:"
  echo "  kubectl set image deployment/dashboard dashboard=${TAG} -n openmemory"
  echo "  kubectl rollout restart deployment/dashboard -n openmemory"
fi
