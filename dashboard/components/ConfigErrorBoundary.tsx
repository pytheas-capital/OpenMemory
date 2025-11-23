'use client';

import { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

/**
 * Error boundary for runtime configuration errors.
 * Catches errors from getServerRuntimeConfig() and displays user-friendly message.
 */
export default class ConfigErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error('Runtime configuration error:', error);
  }

  render() {
    if (this.state.hasError) {
      const error = this.state.error;
      const isConfigError = error?.message.includes('NEXT_PUBLIC_API_URL');

      return (
        <html lang="en">
          <body className="bg-black text-stone-300 p-8">
            <div className="max-w-2xl mx-auto">
              <div className="bg-red-950 border border-red-800 rounded-lg p-6">
                <h1 className="text-2xl font-bold text-red-400 mb-4">
                  ⚠️ Configuration Error
                </h1>

                {isConfigError ? (
                  <div className="space-y-4">
                    <p className="text-stone-200">
                      The OpenMemory dashboard could not start because required environment variables are missing or invalid.
                    </p>

                    <div className="bg-black rounded p-4 font-mono text-sm">
                      <p className="text-red-400 mb-2">Error Details:</p>
                      <pre className="text-stone-300 whitespace-pre-wrap">{error?.message}</pre>
                    </div>

                    <div className="space-y-2">
                      <p className="font-semibold text-stone-100">Required Environment Variables:</p>
                      <ul className="list-disc list-inside space-y-1 text-stone-300 ml-4">
                        <li>
                          <code className="text-amber-400">NEXT_PUBLIC_API_URL</code> - OpenMemory backend API URL (e.g., https://api.example.com)
                        </li>
                        <li>
                          <code className="text-amber-400">NEXT_PUBLIC_API_KEY</code> - API key for authentication (optional but recommended)
                        </li>
                      </ul>
                    </div>

                    <div className="bg-stone-900 rounded p-4">
                      <p className="font-semibold text-stone-100 mb-2">Docker / Kubernetes:</p>
                      <p className="text-sm text-stone-300 mb-2">Add to your deployment:</p>
                      <pre className="text-xs text-stone-400 overflow-x-auto">
{`env:
  - name: NEXT_PUBLIC_API_URL
    value: "https://your-api-url.com"
  - name: NEXT_PUBLIC_API_KEY
    valueFrom:
      secretKeyRef:
        name: openmemory-secrets
        key: api-key`}
                      </pre>
                    </div>

                    <div className="bg-stone-900 rounded p-4">
                      <p className="font-semibold text-stone-100 mb-2">Local Development:</p>
                      <p className="text-sm text-stone-300 mb-2">Set environment variables:</p>
                      <pre className="text-xs text-stone-400">
{`export NEXT_PUBLIC_API_URL=http://localhost:8080
export NEXT_PUBLIC_API_KEY=your-key-here`}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-stone-200">
                      An unexpected error occurred while loading the application configuration.
                    </p>
                    <div className="bg-black rounded p-4 font-mono text-sm">
                      <pre className="text-red-400 whitespace-pre-wrap">{error?.message}</pre>
                    </div>
                  </div>
                )}

                <div className="mt-6 pt-4 border-t border-red-900">
                  <p className="text-sm text-stone-400">
                    Need help? Check the{' '}
                    <a
                      href="https://github.com/yourusername/OpenMemory/blob/main/docs/DEPLOYMENT-CHECKLIST.md"
                      className="text-blue-400 hover:underline"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      deployment documentation
                    </a>{' '}
                    or{' '}
                    <a
                      href="https://github.com/yourusername/OpenMemory/issues"
                      className="text-blue-400 hover:underline"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      file an issue
                    </a>
                    .
                  </p>
                </div>
              </div>
            </div>
          </body>
        </html>
      );
    }

    return this.props.children;
  }
}
