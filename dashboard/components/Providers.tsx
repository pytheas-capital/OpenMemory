"use client";

import { ReactNode } from "react";

interface ProvidersProps {
  children: ReactNode;
}

// BetterAuth doesn't need a provider component like NextAuth
// The auth client is used directly in components via hooks
export function Providers({ children }: ProvidersProps) {
  return <>{children}</>;
}
