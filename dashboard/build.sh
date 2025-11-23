#!/bin/bash
set -e

# Simple Docker build without pushing
VERSION=${1:-1.2.1}
IMAGE_NAME="teknologista/openmemory-dashboard"
TAG="${IMAGE_NAME}:${VERSION}"

echo "🏗️  Building dashboard image: ${TAG}"
echo "📝 Runtime environment variables can be set at container startup"
echo ""

docker build -t "${TAG}" -f Dockerfile .

echo ""
echo "✅ Build complete!"
echo ""
echo "🧪 Test locally:"
echo "  docker run -p 3000:3000 \\"
echo "    -e NEXT_PUBLIC_API_URL=https://memory.treso2.com \\"
echo "    -e NEXT_PUBLIC_API_KEY=your_key \\"
echo "    ${TAG}"
echo ""
echo "🚀 Push to Docker Hub:"
echo "  docker push ${TAG}"
echo ""
echo "📦 Deploy to Kubernetes:"
echo "  kubectl set image deployment/dashboard dashboard=${TAG} -n openmemory"
echo "  kubectl rollout restart deployment/dashboard -n openmemory"
