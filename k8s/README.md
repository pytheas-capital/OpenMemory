# OpenMemory Kubernetes Deployment

This directory contains Kubernetes manifests to deploy OpenMemory with PostgreSQL (with pgvector extension) on Kubernetes.

## Prerequisites

- Kubernetes cluster (v1.19+)
- kubectl configured to access your cluster
- NGINX Ingress Controller installed
- (Optional) cert-manager for automatic TLS certificates
- Storage provisioner for PersistentVolumeClaims

## Quick Start

### 1. Create Secrets File

**IMPORTANT**: The `secret.yaml` file contains sensitive credentials and should NOT be committed to git.

Create your secrets file from the example template:

```bash
# Copy the example file
cp k8s/secret.yaml.example k8s/secret.yaml

# Generate secure keys
openssl rand -base64 32  # For OM_API_KEY
openssl rand -base64 32  # For POSTGRES_PASSWORD
openssl rand -base64 32  # For NEXTAUTH_SECRET

# Edit secret.yaml and update:
# - OM_API_KEY (use the generated key above)
# - POSTGRES_PASSWORD (generate another with: openssl rand -base64 32)
# - NEXTAUTH_SECRET (for dashboard JWT sessions)
# - OPENAI_API_KEY (your OpenAI API key)
# - OM_OPENAI_API_KEY (same as OPENAI_API_KEY)
# - Other provider keys based on your embedding provider choice
```

**Note**: `secret.yaml` is gitignored to prevent accidental commits of sensitive data.

### 2. Review Configuration

Check `configmap.yaml` and adjust settings as needed:

- `OM_TIER`: hybrid, fast, smart, or deep
- `OM_EMBEDDINGS`: openai, gemini, aws, ollama, local, or synthetic
- `OM_METADATA_BACKEND`: postgres (default for K8s deployment)
- `OM_VECTOR_BACKEND`: pgvector (default for K8s deployment)

### 3. Deploy

Deploy all resources at once using kustomize:

```bash
kubectl apply -k k8s/
```

Or deploy individually:

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/pvc-postgres.yaml
kubectl apply -f k8s/pvc-openmemory.yaml
kubectl apply -f k8s/postgres-statefulset.yaml
kubectl apply -f k8s/postgres-service.yaml
kubectl apply -f k8s/openmemory-deployment.yaml
kubectl apply -f k8s/openmemory-service.yaml
kubectl apply -f k8s/ingress.yaml
```

### 4. Verify Deployment

Check the status of all resources:

```bash
# Check namespace
kubectl get all -n openmemory

# Check pods
kubectl get pods -n openmemory

# Check services
kubectl get svc -n openmemory

# Check ingress
kubectl get ingress -n openmemory

# Check PVCs
kubectl get pvc -n openmemory
```

View logs:

```bash
# OpenMemory logs
kubectl logs -n openmemory -l app=openmemory -f

# PostgreSQL logs
kubectl logs -n openmemory -l app=postgres -f
```

### 5. Access the Service

The service will be available at: `http://memory.treso2.com`

## TLS/HTTPS Configuration

To enable TLS, uncomment the TLS section in `ingress.yaml`:

```yaml
tls:
  - hosts:
      - memory.treso2.com
    secretName: openmemory-tls
```

### Using cert-manager

If you have cert-manager installed, uncomment this annotation in `ingress.yaml`:

```yaml
cert-manager.io/cluster-issuer: "letsencrypt-prod"
```

Ensure you have a ClusterIssuer configured:

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: your-email@example.com
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
      - http01:
          ingress:
            class: nginx
```

## Storage Configuration

The default storage requests are:

- PostgreSQL: 20Gi
- OpenMemory data: 10Gi

To use a specific storage class, uncomment and modify in PVC files:

```yaml
storageClassName: your-storage-class
```

## Resource Limits

Default resource limits:

**PostgreSQL:**
- Requests: 512Mi RAM, 250m CPU
- Limits: 2Gi RAM, 1000m CPU

**OpenMemory:**
- Requests: 512Mi RAM, 250m CPU
- Limits: 2Gi RAM, 1000m CPU

Adjust these in the respective StatefulSet/Deployment files based on your workload.

## Scaling

### Scale OpenMemory

```bash
kubectl scale deployment openmemory -n openmemory --replicas=3
```

Note: When using multiple replicas, ensure your setup supports concurrent access to shared storage or use separate PVCs per replica with ReadWriteMany access mode.

### PostgreSQL High Availability

For production, consider using a PostgreSQL operator like:
- [Zalando Postgres Operator](https://github.com/zalando/postgres-operator)
- [Crunchy PostgreSQL Operator](https://github.com/CrunchyData/postgres-operator)
- [CloudNativePG](https://cloudnative-pg.io/)

## Backup and Restore

### PostgreSQL Backup

```bash
# Create a backup
kubectl exec -n openmemory postgres-0 -- pg_dump -U postgres openmemory > backup.sql

# Restore from backup
kubectl exec -i -n openmemory postgres-0 -- psql -U postgres openmemory < backup.sql
```

### OpenMemory Data Backup

```bash
# If using SQLite files in /data
kubectl exec -n openmemory deployment/openmemory -- tar czf - /data | tar xzf -
```

## Troubleshooting

### Pod won't start

Check logs:
```bash
kubectl logs -n openmemory <pod-name>
kubectl describe pod -n openmemory <pod-name>
```

### Database connection issues

Check if PostgreSQL is ready:
```bash
kubectl exec -n openmemory postgres-0 -- pg_isready -U postgres
```

Verify service DNS:
```bash
kubectl run -it --rm debug --image=busybox --restart=Never -n openmemory -- nslookup postgres-service
```

### Ingress not working

Check NGINX Ingress Controller:
```bash
kubectl get pods -n ingress-nginx
kubectl logs -n ingress-nginx <nginx-controller-pod>
```

Check ingress events:
```bash
kubectl describe ingress -n openmemory openmemory-ingress
```

## Cleanup

Remove all resources:

```bash
kubectl delete -k k8s/
```

Or remove namespace (will delete everything):

```bash
kubectl delete namespace openmemory
```

Note: PersistentVolumes might need manual cleanup depending on your storage class reclaim policy.

## Configuration Reference

See `.env.example` in the root directory for detailed configuration options.

Key environment variables are set in:
- `configmap.yaml` - Non-sensitive configuration
- `secret.yaml` - Sensitive data (API keys, passwords)
