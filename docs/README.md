# OpenMemory Documentation

Complete documentation for OpenMemory - Context-Aware Memory System for AI.

## 📚 Documentation Index

### 🚀 Getting Started

- **[Quick Start](QUICK-START.md)** - Deploy OpenMemory in 4 commands
- **[Deployment Ready](DEPLOYMENT-READY.md)** - Complete deployment guide with verification steps
- **[Kubernetes Overview](README-KUBERNETES.md)** - Kubernetes deployment overview and navigation

### 📋 Deployment Guides

- **[Deployment Checklist](DEPLOYMENT-CHECKLIST.md)** - Comprehensive step-by-step deployment checklist
- **[Kubernetes Authentication](kubernetes/README-AUTHENTICATION.md)** - Full Kubernetes deployment guide with authentication
- **[nginx-ingress Authentication](kubernetes/NGINX-INGRESS-AUTH.md)** - How nginx-ingress basic auth works

### 🏗️ Architecture & Implementation

- **[Architecture](../ARCHITECTURE.md)** - System architecture and design (root directory)
- **[Implementation Summary](IMPLEMENTATION-SUMMARY.md)** - What was implemented for dashboard authentication
- **[Migration Guide](../MIGRATION.md)** - Migration information (root directory)

### 🤖 Development

- **[Claude Code Guide](CLAUDE.md)** - Development guidance for Claude Code instances
- **[Plans](../plans/)** - Implementation plans and proposals

### 📖 Project Information

Located in the root directory:
- **[README.md](../README.md)** - Main project README
- **[Contributing](../CONTRIBUTING.md)** - Contribution guidelines
- **[Code of Conduct](../CODE_OF_CONDUCT.md)** - Community code of conduct
- **[Governance](../GOVERNANCE.md)** - Project governance
- **[Security](../SECURITY.md)** - Security policy
- **[Changelog](../CHANGELOG.md)** - Version history
- **[Why OpenMemory](../Why.md)** - Project motivation

## 🎯 Quick Navigation

### I want to...

**Deploy to Kubernetes**
1. Start with [Deployment Ready](DEPLOYMENT-READY.md)
2. Follow [Deployment Checklist](DEPLOYMENT-CHECKLIST.md)
3. Reference [Kubernetes Authentication](kubernetes/README-AUTHENTICATION.md) for troubleshooting

**Understand the System**
1. Read [Architecture](ARCHITECTURE.md)
2. Review [Implementation Summary](IMPLEMENTATION-SUMMARY.md)
3. Check [../plans/](../plans/) for implementation plans

**Develop with Claude Code**
1. Read [Claude Code Guide](CLAUDE.md)
2. Review [Architecture](ARCHITECTURE.md)
3. Check relevant implementation plans in [../plans/](../plans/)

**Deploy Quickly**
1. Go straight to [Quick Start](QUICK-START.md)
2. Run the 4 commands
3. Done!

## 📦 Documentation Structure

```
docs/
├── README.md                           # This file - documentation index
├── QUICK-START.md                      # Fast deployment guide
├── DEPLOYMENT-READY.md                 # Complete deployment guide
├── DEPLOYMENT-CHECKLIST.md             # Step-by-step checklist
├── README-KUBERNETES.md                # Kubernetes overview
├── IMPLEMENTATION-SUMMARY.md           # Implementation summary
├── CLAUDE.md                           # Claude Code development guide
└── kubernetes/
    ├── README-AUTHENTICATION.md        # Full K8s deployment guide
    └── NGINX-INGRESS-AUTH.md          # nginx-ingress auth explanation

plans/
└── dashboard-basic-auth-k8s-nginx-ingress.md  # Implementation plan

Root directory (../):
├── README.md                           # Main project README
├── CONTRIBUTING.md                     # Contribution guidelines
├── CODE_OF_CONDUCT.md                  # Code of conduct
├── GOVERNANCE.md                       # Project governance
├── SECURITY.md                         # Security policy
├── CHANGELOG.md                        # Version history
└── Why.md                              # Project motivation
```

## 🔗 External Resources

- **GitHub Repository**: https://github.com/caviraoss/openmemory
- **Discord Community**: https://discord.gg/P7HaRayqTh
- **Docker Hub**: https://hub.docker.com/r/teknologista/openmemory

## 📝 Contributing to Documentation

Documentation contributions are welcome! Please see [../CONTRIBUTING.md](../CONTRIBUTING.md) for guidelines.

### Documentation Guidelines

- **Deployment guides** → `docs/`
- **Architecture docs** → `docs/`
- **Development guides** → `docs/`
- **Kubernetes-specific** → `docs/kubernetes/`
- **Implementation plans** → `plans/`
- **Project governance** → Root directory

---

**Need help?** Open an issue on [GitHub](https://github.com/caviraoss/openmemory/issues) or ask in [Discord](https://discord.gg/P7HaRayqTh).
