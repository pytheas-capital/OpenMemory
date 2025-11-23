'use client';

import { createContext, useContext } from 'react';

export interface RuntimeConfig {
  NEXT_PUBLIC_API_URL: string;
  NEXT_PUBLIC_API_KEY: string;
}

const RuntimeConfigContext = createContext<RuntimeConfig | null>(null);

interface Props {
  config: RuntimeConfig;
  children: React.ReactNode;
}

/**
 * Provider that makes runtime configuration available to all client components.
 * Config is passed from server and available synchronously (no async fetch needed).
 */
export function RuntimeConfigProvider({ config, children }: Props) {
  return (
    <RuntimeConfigContext.Provider value={config}>
      {children}
    </RuntimeConfigContext.Provider>
  );
}

/**
 * Hook to access runtime configuration in client components.
 * Throws error if used outside RuntimeConfigProvider.
 *
 * @example
 * const { NEXT_PUBLIC_API_URL } = useRuntimeConfig();
 */
export function useRuntimeConfig(): RuntimeConfig {
  const config = useContext(RuntimeConfigContext);

  if (!config) {
    throw new Error(
      'useRuntimeConfig must be used within RuntimeConfigProvider. ' +
      'Make sure your component is wrapped in the provider in layout.tsx'
    );
  }

  return config;
}
