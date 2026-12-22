"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
  LogIn,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { useLanguage } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

export function LoginForm({
  supabaseConfigured,
}: {
  supabaseConfigured: boolean;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);

    if (!email.trim() || !password) {
      setNotice({
        type: "error",
        text: t(
          "メールアドレスとパスワードを入力してください。",
          "Please enter your email and password."
        ),
      });
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) {
          setNotice({ type: "error", text: error.message });
          return;
        }
        setNotice({
          type: "success",
          text: t(
            "登録しました！確認メールをチェックするか、そのままログインしてください。",
            "Account created! Check your email or sign in."
          ),
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setNotice({ type: "error", text: error.message });
          return;
        }
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : t("認証に失敗しました。", "Authentication failed."),
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-8 space-y-6">
      <div className="space-y-1.5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t("Dashboard に戻る", "Back to Dashboard")}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          {t("チームログイン", "Team Login")}
        </h1>
        <p className="text-sm text-zinc-600">
          {t(
            "alt-design-office.tech メンバー用の認証画面です（Supabase Auth）。",
            "Internal team authentication powered by Supabase Auth."
          )}
        </p>
      </div>

      {!supabaseConfigured ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 space-y-3 text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">
                {t("Supabase がまだ未接続です", "Supabase not connected yet")}
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                {t(
                  "`.env` に NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY を追加して再起動すると、このログイン画面とクラウドDBが有効になります。",
                  "Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to .env and restart to enable team auth and cloud storage."
                )}
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center px-3.5 py-2 rounded-lg bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800"
          >
            {t("ローカルモードで続ける", "Continue in Local Mode")}
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4"
        >
          <div className="inline-flex w-full rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={cn(
                "flex-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                mode === "signin"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800"
              )}
            >
              {t("ログイン", "Sign In")}
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={cn(
                "flex-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                mode === "signup"
                  ? "bg-white text-zinc-900 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800"
              )}
            >
              {t("新規メンバー登録", "Sign Up")}
            </button>
          </div>

          {notice && (
            <div
              className={cn(
                "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs",
                notice.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              )}
            >
              {notice.type === "success" ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@alt-design-office.tech"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            {mode === "signin"
              ? t("ログイン", "Sign In")
              : t("アカウント作成", "Create Account")}
          </button>
        </form>
      )}
    </div>
  );
}
