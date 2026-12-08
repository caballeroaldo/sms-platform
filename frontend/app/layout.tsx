import { themeInitScript } from '@/lib/theme/theme';
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { QueryProvider } from "@/lib/components/QueryProvider";
import { Navigation } from "@/lib/components/Navigation";
import { AuthProvider } from "@/lib/contexts/AuthContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SMS Platform",
  description: "SMS Automation Platform - Manage clients, campaigns, and messages",
  icons: {
    icon: '/icon-chat-dots.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeInitScript }} /></head>
      <body className="app-theme min-h-full bg-canvas text-primary antialiased">
        <QueryProvider>
          <AuthProvider>
            <Navigation />
            <main className="min-h-dvh flex flex-col">
              <div className="pt-16 flex-1">{children}</div>
            </main>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}