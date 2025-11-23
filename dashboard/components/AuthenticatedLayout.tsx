"use client";

import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/sidebar";
import Navbar from "@/components/navbar";

export function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const pathname = usePathname();

  // Don't show sidebar/navbar on login page
  const isLoginPage = pathname === "/login";

  if (isLoginPage) {
    return <>{children}</>;
  }

  // Show loading state while checking authentication
  if (status === "loading") {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  // For authenticated routes, show full layout
  if (status === "authenticated") {
    return (
      <>
        <Sidebar />
        <Navbar />
        <main className="ml-20 mt-20 p-4 min-h-screen transition-all duration-300">
          {children}
        </main>
      </>
    );
  }

  // For unauthenticated users on protected routes, middleware will handle redirect
  // This is just a fallback
  return <>{children}</>;
}