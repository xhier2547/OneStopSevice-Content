import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";
import { isR2Configured } from "@/lib/r2";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "alt-design-office.tech | AI Marketing Content Hub",
  description:
    "AI marketing content adaptation and publishing hub for LinkedIn, X, Facebook, and Instagram.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const publishMode = process.env.APP_PUBLISH_MODE ?? "dry_run";
  const supabaseConfigured = isSupabaseServerConfigured();
  const r2Configured = isR2Configured();

  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-zinc-50 text-zinc-900">
        <AppShell
          publishMode={publishMode}
          supabaseConfigured={supabaseConfigured}
          r2Configured={r2Configured}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
