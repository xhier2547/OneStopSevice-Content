"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  PlusSquare,
  SlidersHorizontal,
  BookMarked,
  PlugZap,
  Radio,
  ShieldCheck,
  Database,
  HardDrive,
  Languages,
  LogOut,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

interface AppShellProps {
  children: React.ReactNode;
  publishMode: string;
  supabaseConfigured: boolean;
  r2Configured: boolean;
}

const NAV_ITEMS = [
  {
    href: "/",
    labelEn: "Dashboard",
    labelJa: "ダッシュボード",
    subJa: "パイプライン",
    subEn: "Pipeline",
    icon: LayoutDashboard,
  },
  {
    href: "/campaigns/new",
    labelEn: "New Campaign",
    labelJa: "新規投稿",
    subJa: "ブリーフ＆素材",
    subEn: "Brief & Media",
    icon: PlusSquare,
  },
  {
    href: "/brand-voice",
    labelEn: "Brand Voice",
    labelJa: "ブランド規定",
    subJa: "トーン・NG語",
    subEn: "Tone & NG Words",
    icon: SlidersHorizontal,
  },
  {
    href: "/knowledge",
    labelEn: "Knowledge Base",
    labelJa: "ナレッジ管理",
    subJa: "辞書・NDA分類",
    subEn: "Glossary & NDA",
    icon: BookMarked,
  },
  {
    href: "/sandbox",
    labelEn: "Sandbox Feed",
    labelJa: "サンドボックス",
    subJa: "テスト公開先",
    subEn: "Dry-Run Feed",
    icon: Radio,
  },
  {
    href: "/settings/connections",
    labelEn: "Connections",
    labelJa: "SNS連携",
    subJa: "API・配信ログ",
    subEn: "API & Logs",
    icon: PlugZap,
  },
];

function SidebarNavLinks({ pathname }: { pathname: string | null }) {
  const { locale } = useLanguage();

  return (
    <nav className="p-3 space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname !== null &&
          (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href));

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors",
              isActive
                ? "bg-zinc-900 text-white font-medium shadow-xs"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            )}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <div className="flex flex-col leading-tight">
              <span>{locale === "en" ? item.labelEn : item.labelJa}</span>
              <span
                className={cn(
                  "text-[10px]",
                  isActive ? "text-zinc-300" : "text-zinc-400"
                )}
              >
                {locale === "en" ? item.subEn : item.subJa}
              </span>
            </div>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarNav() {
  const pathname = usePathname();
  return <SidebarNavLinks pathname={pathname} />;
}

function SidebarUserSection({
  supabaseConfigured,
}: {
  supabaseConfigured: boolean;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    const supabase = createBrowserSupabaseClient();

    supabase.auth.getUser().then(({ data }) => {
      if (active) setUserEmail(data.user?.email ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUserEmail(session?.user?.email ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabaseConfigured]);

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  if (!supabaseConfigured || !userEmail) {
    return (
      <Link
        href="/login"
        className="block w-full text-center text-[11px] font-medium text-zinc-600 hover:text-zinc-900 border border-zinc-200 bg-white rounded-md py-1.5 transition-colors"
      >
        {t("チームログイン / Auth", "Team Login / Auth")}
      </Link>
    );
  }

  const displayName = userEmail.endsWith("@alt-design-office.tech")
    ? userEmail.replace("@alt-design-office.tech", "")
    : userEmail;

  return (
    <div className="pt-2 border-t border-zinc-200/70 space-y-2">
      <div className="flex items-center gap-2 text-[11px] text-zinc-700 min-w-0">
        <User className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
        <span className="truncate font-medium" title={userEmail}>
          {displayName}
        </span>
      </div>
      <button
        type="button"
        onClick={handleSignOut}
        className="w-full inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-zinc-700 hover:text-red-700 hover:border-red-200 hover:bg-red-50 border border-zinc-200 bg-white rounded-md py-1.5 transition-colors cursor-pointer"
      >
        <LogOut className="w-3.5 h-3.5" />
        {t("ログアウト", "Sign Out")}
      </button>
    </div>
  );
}

function AppShellInner({
  children,
  publishMode,
  supabaseConfigured,
  r2Configured,
  isLoginPage,
}: AppShellProps & { isLoginPage: boolean }) {
  const { locale, setLocale, t } = useLanguage();
  const isDryRun = publishMode !== "live";

  if (isLoginPage) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 px-4 py-10">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-zinc-50 text-zinc-900">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-zinc-200 bg-white flex flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="px-5 py-5 border-b border-zinc-100 space-y-3">
            <Link href="/" className="block group">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-zinc-900 text-white flex items-center justify-center text-xs font-semibold tracking-tight">
                  alt
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900 truncate group-hover:text-zinc-700 transition-colors">
                    alt-design-office
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    AI Content Hub
                  </div>
                </div>
              </div>
            </Link>

            {/* Language Switcher */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                <Languages className="w-3.5 h-3.5" />
                {t("言語", "Language")}
              </span>
              <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setLocale("ja")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer",
                    locale === "ja"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  )}
                >
                  日本語
                </button>
                <button
                  type="button"
                  onClick={() => setLocale("en")}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer",
                    locale === "en"
                      ? "bg-zinc-900 text-white"
                      : "text-zinc-600 hover:text-zinc-900"
                  )}
                >
                  EN
                </button>
              </div>
            </div>
          </div>

          <Suspense fallback={<SidebarNavLinks pathname={null} />}>
            <SidebarNav />
          </Suspense>
        </div>

        {/* Environment status footer */}
        <div className="p-4 border-t border-zinc-100 space-y-2.5 bg-zinc-50/60">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <ShieldCheck className="w-3.5 h-3.5" />
              {t("配信モード", "Publish Mode")}
            </span>
            <span
              className={cn(
                "px-2 py-0.5 rounded-full font-medium text-[10px] tracking-wide uppercase",
                isDryRun
                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                  : "bg-emerald-100 text-emerald-800 border border-emerald-200"
              )}
            >
              {isDryRun ? "Dry-Run" : "Live"}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <Database className="w-3.5 h-3.5" />
              Supabase
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-medium",
                supabaseConfigured ? "text-emerald-700" : "text-zinc-500"
              )}
            >
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  supabaseConfigured ? "bg-emerald-500" : "bg-zinc-400"
                )}
              />
              {supabaseConfigured
                ? t("接続済み", "Connected")
                : t("ローカル", "Fallback")}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <HardDrive className="w-3.5 h-3.5" />
              Storage
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-medium",
                r2Configured || supabaseConfigured
                  ? "text-emerald-700"
                  : "text-zinc-500"
              )}
            >
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  r2Configured || supabaseConfigured
                    ? "bg-emerald-500"
                    : "bg-zinc-400"
                )}
              />
              {r2Configured
                ? "R2"
                : supabaseConfigured
                  ? "Supabase"
                  : t("ローカル", "Local")}
            </span>
          </div>

          <SidebarUserSection supabaseConfigured={supabaseConfigured} />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="max-w-6xl mx-auto px-6 py-8 md:px-10">{children}</div>
      </main>
    </div>
  );
}

function AppShellWithPath(props: AppShellProps) {
  const pathname = usePathname();
  return <AppShellInner {...props} isLoginPage={pathname === "/login"} />;
}

export function AppShell(props: AppShellProps) {
  return (
    <Suspense
      fallback={<AppShellInner {...props} isLoginPage={false} />}
    >
      <AppShellWithPath {...props} />
    </Suspense>
  );
}
