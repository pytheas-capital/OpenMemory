#!/bin/bash
set -e

# Simple Docker build without pushing
VERSION=${1:-1.2.1}
IMAGE_NAME="teknologista/openmemory-backend"
TAG="${IMAGE_NAME}:${VERSION}"

echo "🏗️  Building backend image: ${TAG}"
echo "📝 Environment variables can be set at container startup"
echo ""

docker build -t "${TAG}" -f Dockerfile .

echo ""
echo "✅ Build complete!"
echo ""
echo "🧪 Test locally:"
echo "  docker run -p 8080:8080 \\"
echo "    -e OM_API_KEY=your_api_key \\"
echo "    -e OM_ALLOWED_ORIGINS=http://localhost:3000 \\"
echo "    -e OM_TIER=smart \\"
echo "    ${TAG}"
echo ""
echo "🚀 Push to Docker Hub:"
echo "  docker push ${TAG}"
echo ""
echo "📦 Deploy to Kubernetes:"
echo "  kubectl set image deployment/openmemory openmemory=${TAG} -n openmemory"
echo "  kubectl rollout restart deployment/openmemory -n openmemory"
echo ""
