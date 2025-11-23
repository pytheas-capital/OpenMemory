#!/bin/bash
set -e

# Build and push OpenMemory Backend Docker image for multi-architecture
# Usage: ./build-and-push.sh [version] [--no-push]

VERSION=${1:-1.2.1}
PUSH_FLAG="--push"

# Check for --no-push flag
if [[ "$*" == *"--no-push"* ]]; then
  PUSH_FLAG=""
  echo "⚠️  Running in build-only mode (no push)"
fi

IMAGE_NAME="teknologista/openmemory-backend"
TAG="${IMAGE_NAME}:${VERSION}"
LATEST_TAG="${IMAGE_NAME}:latest"

echo "🏗️  Building multi-arch backend image: ${TAG}"
echo "🏗️  Platforms: linux/amd64, linux/arm64"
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
  echo "  kubectl set image deployment/openmemory openmemory=${TAG} -n openmemory"
  echo "  kubectl rollout restart deployment/openmemory -n openmemory"
fi
