"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
  LogIn,
  ShieldCheck,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { useLanguage } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

const USERNAME_DOMAIN = "alt-design-office.tech";

function normalizeIdentifierToEmail(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return "";
  return trimmed.includes("@") ? trimmed : `${trimmed}@${USERNAME_DOMAIN}`;
}

export function LoginForm({
  supabaseConfigured,
}: {
  supabaseConfigured: boolean;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const signupDisabled = process.env.NEXT_PUBLIC_DISABLE_SIGNUP === "true";

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);

    const email = normalizeIdentifierToEmail(identifier);
    if (!email || !password) {
      setNotice({
        type: "error",
        text: t(
          "ユーザー名（またはメール）とパスワードを入力してください。",
          "Please enter your username (or email) and password."
        ),
      });
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      if (mode === "signup" && !signupDisabled) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });
        if (error) {
          setNotice({ type: "error", text: error.message });
          return;
        }
        if (data.session) {
          router.push("/");
          router.refresh();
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
          email,
          password,
        });
        if (error) {
          setNotice({ type: "error", text: error.message });
          return;
        }

        const params = new URLSearchParams(window.location.search);
        const nextParam = params.get("next");
        const safeNext =
          nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
            ? nextParam
            : "/";

        router.push(safeNext);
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
    <div className="w-full max-w-md space-y-6">
      <div className="text-center space-y-2">
        <div className="w-11 h-11 rounded-xl bg-zinc-900 text-white flex items-center justify-center text-sm font-semibold tracking-tight mx-auto shadow-xs">
          alt
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          {t("チームログイン", "Team Login")}
        </h1>
        <p className="text-sm text-zinc-500">
          alt-design-office.tech · AI Marketing Content Hub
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
                  "`.env` に Supabase のキーを追加して再起動すると、このログイン画面と認証ガードが有効になります。",
                  "Add Supabase keys to .env and restart to enable login and route protection."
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
          className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs space-y-4"
        >
          {!signupDisabled && (
            <div className="inline-flex w-full rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setNotice(null);
                }}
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
                onClick={() => {
                  setMode("signup");
                  setNotice(null);
                }}
                className={cn(
                  "flex-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer",
                  mode === "signup"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                {t("新規登録", "Sign Up")}
              </button>
            </div>
          )}

          {notice && (
            <div
              role={notice.type === "error" ? "alert" : "status"}
              aria-live="polite"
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
            <label
              htmlFor="login-identifier"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              {t("ユーザー名 / メールアドレス", "Username or Email")}
            </label>
            <input
              id="login-identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={`admin / name@${USERNAME_DOMAIN}`}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
            />
            {identifier.trim() && !identifier.includes("@") && (
              <p className="text-[11px] text-zinc-500 mt-1 font-mono">
                → {normalizeIdentifierToEmail(identifier)}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              {t("パスワード", "Password")}
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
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

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500 pt-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            {t(
              "認証済みチームメンバーのみアクセス可能",
              "Protected by Supabase Auth"
            )}
          </div>
        </form>
      )}
    </div>
  );
}
