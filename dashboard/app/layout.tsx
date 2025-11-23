import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import RuntimeConfigProvider from "@/components/RuntimeConfigProvider";
import ConfigErrorBoundary from "@/components/ConfigErrorBoundary";
import { getServerRuntimeConfig } from "@/lib/runtime-config";
import { Providers } from "@/components/Providers";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});

export const metadata: Metadata = {
    title: "OpenMemory Dashboard",
    description: "Memory analytics and monitoring dashboard",
    icons: {
        icon: '/favicon.ico',
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    // Trigger dynamic rendering (more efficient than force-dynamic)
    cookies();

    // Read runtime config on the server (read at request time, not build time)
    const config = getServerRuntimeConfig();

    return (
        <html lang="en">
            <body
                className={`${geistSans.variable} ${geistMono.variable} antialiased bg-black text-stone-300`}
                suppressHydrationWarning
            >
                <Providers>
                    <ConfigErrorBoundary>
                        <RuntimeConfigProvider config={config}>
                            <AuthenticatedLayout>
                                {children}
                            </AuthenticatedLayout>
                        </RuntimeConfigProvider>
                    </ConfigErrorBoundary>
                </Providers>
            </body>
        </html>
    );
}
