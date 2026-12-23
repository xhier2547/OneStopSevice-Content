"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Play,
  PlugZap,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Trash2,
  KeyRound,
  FlaskConical,
  Link2,
  RefreshCw,
} from "lucide-react";
import { PLATFORMS, PLATFORM_SPECS, type Platform } from "@/types/domain";
import type {
  AccountType,
  PublishLogRecord,
  SafeSocialConnection,
} from "@/lib/publish-store";
import type { AuditLogRecord } from "@/lib/audit-store";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  personal_test: "Personal Test",
  company: "Company",
  sandbox: "Sandbox",
};

const ACCOUNT_ID_PLACEHOLDER: Record<Platform, { ja: string; en: string }> = {
  linkedin: {
    ja: "urn:li:person:... または urn:li:organization:...",
    en: "urn:li:person:... or urn:li:organization:...",
  },
  x: {
    ja: "任意 (例: @your_handle)",
    en: "Optional (e.g. @your_handle)",
  },
  facebook: {
    ja: "Facebook Page ID (数値)",
    en: "Facebook Page ID (numeric)",
  },
  instagram: {
    ja: "IG Business/Creator Account ID (数値)",
    en: "IG Business/Creator Account ID (numeric)",
  },
};

const PLATFORM_TOKEN_GUIDES: Record<
  Platform,
  {
    portalLabel: string;
    portalUrl: string;
    scopes: string[];
    stepsJa: string[];
    stepsEn: string[];
  }
> = {
  linkedin: {
    portalLabel: "LinkedIn Developers",
    portalUrl: "https://www.linkedin.com/developers/apps",
    scopes: ["openid", "profile", "w_member_social"],
    stepsJa: [
      "Appを作成し、Productsタブで「Share on LinkedIn」と「Sign In with LinkedIn using OpenID Connect」を有効化します。",
      "Auth → OAuth 2.0 tools から Access Token（有効期限 約60日）を生成します。",
      "GET https://api.linkedin.com/v2/userinfo を呼び出し、返却された sub の値を使って「urn:li:person:<sub_id>」を下のID欄に入力します。",
      "会社ページで使う場合は w_organization_social を申請し、「urn:li:organization:<org_id>」へ差し替えてください。",
    ],
    stepsEn: [
      'Create an app and enable "Share on LinkedIn" and "Sign In with LinkedIn using OpenID Connect" under Products.',
      "Generate an Access Token (~60 days) from Auth → OAuth 2.0 tools.",
      'Call GET https://api.linkedin.com/v2/userinfo and paste "urn:li:person:<sub_id>" into the Account ID field below.',
      'For a company page later, request w_organization_social and switch to "urn:li:organization:<org_id>".',
    ],
  },
  x: {
    portalLabel: "X Developer Portal",
    portalUrl: "https://developer.x.com/en/portal/dashboard",
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
    stepsJa: [
      "Free Tier で Project / App を作成します。",
      "User authentication settings で App permissions を「Read and write」にし、OAuth 2.0 を有効化します。",
      "OAuth 2.0 Authorization Code (PKCE) で User Access Token（Bearer）を取得して貼り付けます。",
      "Account ID 欄は任意です（@handle などのメモを入れておくと管理しやすくなります）。",
    ],
    stepsEn: [
      "Create a Project and App under the Free Tier.",
      'In User authentication settings, set App permissions to "Read and write" and enable OAuth 2.0.',
      "Obtain an OAuth 2.0 User Access Token (Bearer) via Authorization Code (PKCE) and paste it below.",
      "The Account ID field is optional (you can note your @handle for reference).",
    ],
  },
  facebook: {
    portalLabel: "Meta Graph API Explorer",
    portalUrl: "https://developers.facebook.com/tools/explorer/",
    scopes: ["pages_show_list", "pages_manage_posts", "pages_read_engagement"],
    stepsJa: [
      "Meta for Developers で App を作成（Development Mode のままで自分のテストPageに投稿可能です）。",
      "Graph API Explorer で作成した App を選び、上記3つの Permissions を追加して「Generate Access Token」をクリックします。",
      "クエリ欄で「me/accounts」を実行し、対象 Page の id を Account ID 欄へ、access_token を Access Token 欄へ貼り付けます。",
      "本番運用では長期トークン（Long-lived Page Token）を発行し、有効期限をメモしておくと安心です。",
    ],
    stepsEn: [
      "Create an App in Meta for Developers (Development Mode works for your own test Page without App Review).",
      'In Graph API Explorer, select your App, add the 3 permissions above, and click "Generate Access Token".',
      'Run GET "me/accounts", then copy your Page "id" into Account ID and Page "access_token" into Access Token below.',
      "For production, exchange for a Long-lived Page Token and record the expiry date.",
    ],
  },
  instagram: {
    portalLabel: "Meta Graph API Explorer",
    portalUrl: "https://developers.facebook.com/tools/explorer/",
    scopes: ["instagram_basic", "instagram_content_publish", "pages_show_list"],
    stepsJa: [
      "Instagramアカウントを Professional（Creator / Business）に切り替え、Facebook Page にリンクします。",
      "Graph API Explorer で上記 Permissions を付与した Access Token を生成します。",
      "「{page_id}?fields=instagram_business_account」を実行し、返却された instagram_business_account.id を Account ID 欄へ入力します。",
      "※ Live画像投稿には Cloudflare R2 などの Public HTTPS 画像URLが必要です。",
    ],
    stepsEn: [
      "Switch your Instagram account to Professional (Creator or Business) and link it to a Facebook Page.",
      "In Graph API Explorer, generate an Access Token with the permissions listed above.",
      'Run GET "{page_id}?fields=instagram_business_account" and paste the returned id into Account ID below.',
      "Note: Live IG image publishing requires a Public HTTPS URL (such as Cloudflare R2).",
    ],
  },
};

const OAUTH_ENV_HINT: Record<Platform, string> = {
  linkedin: "LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET",
  x: "X_CLIENT_ID / X_CLIENT_SECRET",
  facebook: "META_APP_ID / META_APP_SECRET",
  instagram: "META_APP_ID / META_APP_SECRET",
};

function getTokenExpiryInfo(expiresAt: string | null): {
  status: "expired" | "expiring_soon" | "ok";
  daysLeft: number;
} | null {
  if (!expiresAt) return null;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return null;
  const daysLeft = Math.ceil(diffMs / 86_400_000);
  if (daysLeft < 0) return { status: "expired", daysLeft: 0 };
  if (daysLeft <= 7) return { status: "expiring_soon", daysLeft };
  return { status: "ok", daysLeft };
}

export function ConnectionsManager() {
  const { t, locale } = useLanguage();
  const [publishMode, setPublishMode] = useState<"dry_run" | "live">("dry_run");
  const [connections, setConnections] = useState<SafeSocialConnection[]>([]);
  const [logs, setLogs] = useState<PublishLogRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [oauthConfigured, setOauthConfigured] = useState<
    Partial<Record<Platform, boolean>>
  >({});
  const [loading, setLoading] = useState(true);
  const [guideOpen, setGuideOpen] = useState(true);

  const [editingPlatform, setEditingPlatform] = useState<Platform | null>(null);
  const [formAccountType, setFormAccountType] =
    useState<AccountType>("personal_test");
  const [formAccountName, setFormAccountName] = useState("");
  const [formAccountId, setFormAccountId] = useState("");
  const [formToken, setFormToken] = useState("");
  const [formExpiresAt, setFormExpiresAt] = useState("");
  const [savingPlatform, setSavingPlatform] = useState<Platform | null>(null);

  const [runningScheduler, setRunningScheduler] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  async function refresh() {
    const [res, auditRes] = await Promise.all([
      fetch("/api/connections", { cache: "no-store" }),
      fetch("/api/audit-logs", { cache: "no-store" }),
    ]);
    if (res.ok) {
      const json = await res.json();
      setPublishMode(json.publishMode === "live" ? "live" : "dry_run");
      setConnections(json.connections ?? []);
      setLogs(json.logs ?? []);
      setOauthConfigured(json.oauthConfigured ?? {});
    }
    if (auditRes.ok) {
      const auditJson = await auditRes.json();
      setAuditLogs(
        Array.isArray(auditJson.logs)
          ? auditJson.logs
          : Array.isArray(auditJson.data)
            ? auditJson.data
            : []
      );
    }
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const oauthSuccess = params.get("oauthSuccess");
    const oauthError = params.get("oauthError");
    const errPlatform = params.get("platform");

    let oauthNotice: { type: "success" | "error"; text: string } | null = null;
    if (oauthSuccess || oauthError) {
      if (oauthSuccess && (PLATFORMS as readonly string[]).includes(oauthSuccess)) {
        const label = PLATFORM_SPECS[oauthSuccess as Platform].label;
        oauthNotice = {
          type: "success",
          text: `${label} OAuth connected successfully.`,
        };
      } else if (oauthError) {
        const hint =
          oauthError === "missing_env" &&
          errPlatform &&
          (PLATFORMS as readonly string[]).includes(errPlatform)
            ? `Missing env vars: ${OAUTH_ENV_HINT[errPlatform as Platform]}`
            : `OAuth error: ${oauthError}`;
        oauthNotice = { type: "error", text: hint };
      }
      window.history.replaceState({}, "", window.location.pathname);
    }

    async function load() {
      try {
        const [res, auditRes] = await Promise.all([
          fetch("/api/connections", { cache: "no-store" }),
          fetch("/api/audit-logs", { cache: "no-store" }),
        ]);
        if (!active) return;
        if (res.ok) {
          const json = await res.json();
          if (!active) return;
          setPublishMode(json.publishMode === "live" ? "live" : "dry_run");
          setConnections(json.connections ?? []);
          setLogs(json.logs ?? []);
          setOauthConfigured(json.oauthConfigured ?? {});
          if (oauthNotice) setNotice(oauthNotice);
        }
        if (auditRes.ok) {
          const auditJson = await auditRes.json();
          if (!active) return;
          setAuditLogs(
            Array.isArray(auditJson.logs)
              ? auditJson.logs
              : Array.isArray(auditJson.data)
                ? auditJson.data
                : []
          );
        }
      } catch {
        if (active) {
          setNotice({ type: "error", text: "連携状態の取得に失敗しました。" });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  function openEditor(conn: SafeSocialConnection) {
    setEditingPlatform(conn.platform);
    setFormAccountType(
      conn.status === "connected" ? conn.accountType : "personal_test"
    );
    setFormAccountName(conn.accountName ?? "");
    setFormAccountId(conn.externalAccountId ?? "");
    setFormToken("");
    setFormExpiresAt(conn.expiresAt ? conn.expiresAt.slice(0, 10) : "");
    setNotice(null);
  }

  async function connectSandbox(platform: Platform) {
    setSavingPlatform(platform);
    setNotice(null);
    try {
      const spec = PLATFORM_SPECS[platform];
      const res = await fetch(`/api/connections/${platform}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountType: "sandbox",
          accountName: `${spec.label} Sandbox (Test)`,
          externalAccountId: `sandbox_${platform}`,
        }),
      });
      if (!res.ok) {
        setNotice({ type: "error", text: "Sandbox接続に失敗しました。" });
        return;
      }
      await refresh();
      setNotice({
        type: "success",
        text: `${spec.label} を Sandbox テストアカウントとして接続しました。`,
      });
    } finally {
      setSavingPlatform(null);
    }
  }

  async function saveConnection(platform: Platform) {
    if (!formAccountName.trim()) {
      setNotice({ type: "error", text: "アカウント名を入力してください。" });
      return;
    }

    setSavingPlatform(platform);
    setNotice(null);
    try {
      const res = await fetch(`/api/connections/${platform}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountType: formAccountType,
          accountName: formAccountName.trim(),
          externalAccountId: formAccountId.trim() || null,
          accessToken: formToken.trim() || undefined,
          expiresAt: formExpiresAt
            ? new Date(formExpiresAt).toISOString()
            : null,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setNotice({
          type: "error",
          text: json.error ?? "連携情報の保存に失敗しました。",
        });
        return;
      }
      setEditingPlatform(null);
      setFormToken("");
      await refresh();
      setNotice({
        type: "success",
        text: `${PLATFORM_SPECS[platform].label} の連携情報を暗号化して保存しました。`,
      });
    } finally {
      setSavingPlatform(null);
    }
  }

  async function disconnect(platform: Platform) {
    setSavingPlatform(platform);
    setNotice(null);
    try {
      await fetch(`/api/connections/${platform}`, { method: "DELETE" });
      if (editingPlatform === platform) setEditingPlatform(null);
      await refresh();
      setNotice({
        type: "info",
        text: `${PLATFORM_SPECS[platform].label} の連携を解除しました。`,
      });
    } finally {
      setSavingPlatform(null);
    }
  }

  async function refreshToken(platform: Platform) {
    setSavingPlatform(platform);
    setNotice(null);
    try {
      const res = await fetch(`/api/connections/${platform}/refresh`, {
        method: "POST",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: "error",
          text:
            json.error ??
            t("トークンの更新に失敗しました。", "Failed to refresh token."),
        });
        return;
      }
      await refresh();
      setNotice({
        type: "success",
        text: t(
          `${PLATFORM_SPECS[platform].label} のトークンを更新しました。`,
          `${PLATFORM_SPECS[platform].label} token refreshed successfully.`
        ),
      });
    } finally {
      setSavingPlatform(null);
    }
  }

  async function handleRunScheduler() {
    setRunningScheduler(true);
    setNotice(null);
    try {
      const res = await fetch("/api/scheduler/run", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: "スケジューラ実行に失敗しました。" });
        return;
      }
      const s = json.data as {
        processed: number;
        succeeded: number;
        failed: number;
        tokenRefresh?: { refreshed: number; expired: number };
      };
      await refresh();
      const refreshSuffix =
        s.tokenRefresh && s.tokenRefresh.refreshed > 0
          ? t(
              ` / トークン更新 ${s.tokenRefresh.refreshed}件`,
              ` / Refreshed ${s.tokenRefresh.refreshed} token(s)`
            )
          : "";
      setNotice({
        type: s.failed > 0 ? "error" : "success",
        text:
          s.processed === 0
            ? t(
                `現在、配信時刻を迎えた予約投稿はありません。${refreshSuffix}`,
                `No due scheduled posts right now.${refreshSuffix}`
              )
            : t(
                `予約投稿を実行しました: 対象 ${s.processed}件 / 成功 ${s.succeeded}件 / 失敗 ${s.failed}件${refreshSuffix}`,
                `Scheduled run complete: ${s.processed} due / ${s.succeeded} succeeded / ${s.failed} failed${refreshSuffix}`
              ),
      });
    } finally {
      setRunningScheduler(false);
    }
  }

  const isDryRun = publishMode !== "live";

  return (
    <div className="space-y-6">
      {/* Publish Mode & Scheduler Runner */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              {t("現在の配信モード:", "Current Publish Mode:")}{" "}
              {isDryRun ? "Dry-Run (Sandbox)" : "Live Official API"}
            </div>
            <p className="text-xs text-amber-800 mt-0.5">
              {isDryRun
                ? t(
                    "APP_PUBLISH_MODE=dry_run の間は実際のSNSへ送信せず、ログ記録とエラー/リトライ検証のみ安全に行います。",
                    "While APP_PUBLISH_MODE=dry_run, posts are routed to Sandbox Feed instead of live social APIs."
                  )
                : t(
                    "Liveモードが有効です。登録されたAccess Token（個人テストまたは会社アカウント）で実際に投稿されます。",
                    "Live mode is active. Registered tokens will publish directly to the selected accounts."
                  )}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={runningScheduler}
          onClick={handleRunScheduler}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 shrink-0 cursor-pointer"
        >
          {runningScheduler ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          Run Due Scheduled Posts
        </button>
      </div>

      {notice && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm",
            notice.type === "success" &&
              "border-emerald-200 bg-emerald-50 text-emerald-800",
            notice.type === "info" && "border-sky-200 bg-sky-50 text-sky-900",
            notice.type === "error" && "border-red-200 bg-red-50 text-red-800"
          )}
        >
          {notice.type === "success" && (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          {notice.type === "error" && (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Personal Test Account Setup Guide */}
      <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-zinc-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
            <FlaskConical className="w-4 h-4 text-zinc-700" />
            {t(
              "個人アカウントでのテスト連携ガイド（会社アカウント取得前の手順）",
              "Personal Test Account Setup Guide"
            )}
          </div>
          {guideOpen ? (
            <ChevronUp className="w-4 h-4 text-zinc-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-500" />
          )}
        </button>

        {guideOpen && (
          <div className="px-5 pb-5 pt-2 border-t border-zinc-100 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed text-zinc-600">
            <div className="space-y-1.5">
              <div className="font-semibold text-zinc-900">
                {t("LinkedIn（個人テスト可）", "LinkedIn (Personal Test OK)")}
              </div>
              <p>
                {t(
                  "Developer PortalでAppを作成し、Share on LinkedIn を有効化。Access Tokenと自分の urn:li:person:... を登録します（本番は会社ページの urn:li:organization:... に差し替えるだけ）。",
                  "Create an App, enable Share on LinkedIn, and paste your Access Token + urn:li:person:... (swap to urn:li:organization:... for company page later)."
                )}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-zinc-900">
                {t("X / Twitter（Free Tier）", "X / Twitter (Free Tier)")}
              </div>
              <p>
                {t(
                  "X Developer PortalのFree TierでOAuth 2.0 (tweet.write) Tokenを取得して登録します。会社アカウント取得後は同じ手順でTokenを更新するだけです。",
                  "Use X Developer Portal Free Tier to generate an OAuth 2.0 (tweet.write) token. Update the token when switching to the company account."
                )}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-zinc-900">
                Facebook / Instagram
              </div>
              <p>
                {t(
                  "個人FBでテスト用Pageを作成し、IGをProfessionalに切り替えて紐付けます。Development Modeなら審査前でも自分宛の投稿テストが可能です（IG画像投稿にはR2等のHTTPS URLが必要）。",
                  "Create a personal FB test Page and link a Professional IG account. Development Mode lets you test before App Review (IG live images need public HTTPS URLs like R2)."
                )}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Platform Connection Cards */}
      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-sm text-zinc-500">
          {t("連携状態を読み込み中です...", "Loading connections...")}
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PLATFORMS.map((platform) => {
            const spec = PLATFORM_SPECS[platform];
            const conn = connections.find((c) => c.platform === platform) ?? {
              platform,
              status: "disconnected" as const,
              accountType: "sandbox" as const,
              accountName: null,
              externalAccountId: null,
              hasToken: false,
              hasRefreshToken: false,
              expiresAt: null,
              updatedAt: "",
            };
            const isConnected = conn.status === "connected";
            const isEditing = editingPlatform === platform;
            const isBusy = savingPlatform === platform;
            const isOAuthReady = Boolean(oauthConfigured[platform]);
            const expiryInfo = isConnected
              ? getTokenExpiryInfo(conn.expiresAt)
              : null;

            return (
              <div
                key={platform}
                className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-xs font-semibold text-zinc-800 shrink-0">
                      {spec.shortLabel}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-zinc-900">
                          {spec.label}
                        </h2>
                        {isConnected && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-700">
                            {ACCOUNT_TYPE_LABEL[conn.accountType]}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {isConnected
                          ? conn.accountName
                          : `Adapter: ${isDryRun ? "MockDryRunAdapter" : "LiveAdapter"}`}
                      </p>
                      {isConnected && conn.externalAccountId && (
                        <p className="text-[11px] font-mono text-zinc-400 truncate max-w-[240px]">
                          ID: {conn.externalAccountId}
                        </p>
                      )}
                      {isConnected && conn.expiresAt && (
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <p className="text-[11px] text-zinc-400">
                            {t("期限:", "Expires:")}{" "}
                            {new Date(conn.expiresAt).toLocaleDateString("ja-JP")}
                          </p>
                          {expiryInfo?.status === "expired" && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] font-semibold text-red-700">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {t("期限切れ", "Expired")}
                            </span>
                          )}
                          {expiryInfo?.status === "expiring_soon" && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {t(
                                `残り${expiryInfo.daysLeft}日`,
                                `Expires in ${expiryInfo.daysLeft}d`
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium shrink-0",
                      isConnected
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-zinc-100 text-zinc-600"
                    )}
                  >
                    {isConnected ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <PlugZap className="w-3.5 h-3.5" />
                    )}
                    {isConnected
                      ? t("接続済み", "Connected")
                      : t("未接続", "Disconnected")}
                  </span>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-100">
                  <a
                    href={`/api/oauth/${platform}/start`}
                    title={
                      isOAuthReady
                        ? t(
                            `${spec.label} と OAuth 2.0 で接続`,
                            `Connect ${spec.label} via OAuth 2.0`
                          )
                        : t(
                            `環境変数が必要です: ${OAUTH_ENV_HINT[platform]}`,
                            `Requires env: ${OAUTH_ENV_HINT[platform]}`
                          )
                    }
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                      isOAuthReady
                        ? "bg-indigo-600 text-white hover:bg-indigo-700"
                        : "border border-dashed border-zinc-300 bg-zinc-50 text-zinc-500 hover:bg-zinc-100"
                    )}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {t("1-Click OAuth", "1-Click OAuth")}
                  </a>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => connectSandbox(platform)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    {t("Sandbox接続", "Connect Sandbox")}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      isEditing ? setEditingPlatform(null) : openEditor(conn)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {isEditing
                      ? t("閉じる", "Close")
                      : t("トークン登録 / 編集", "Register / Edit Token")}
                  </button>
                  {isConnected && conn.hasRefreshToken && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => refreshToken(platform)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {t("トークン更新", "Refresh Token")}
                    </button>
                  )}
                  {isConnected && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => disconnect(platform)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 ml-auto cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t("解除", "Disconnect")}
                    </button>
                  )}
                </div>
                {!isOAuthReady && (
                  <p className="text-[10px] text-zinc-400">
                    {t(
                      `OAuth未設定: .env に ${OAUTH_ENV_HINT[platform]} を設定すると1クリック接続が有効になります。`,
                      `OAuth setup: set ${OAUTH_ENV_HINT[platform]} in .env to enable 1-click connect.`
                    )}
                  </p>
                )}

                {/* Inline Token Form */}
                {isEditing && (() => {
                  const guide = PLATFORM_TOKEN_GUIDES[platform];
                  const steps = locale === "en" ? guide.stepsEn : guide.stepsJa;
                  return (
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 space-y-3">
                      {/* Per-platform step-by-step key guide */}
                      <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 space-y-2 text-[11px] text-sky-950">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            {t("キーの取得手順", "How to get this key")}
                          </span>
                          <a
                            href={guide.portalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                          >
                            {guide.portalLabel}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {guide.scopes.map((scope) => (
                            <span
                              key={scope}
                              className="px-1.5 py-0.5 rounded bg-white border border-sky-200 font-mono text-[10px] text-sky-800"
                            >
                              {scope}
                            </span>
                          ))}
                        </div>
                        <ol className="list-decimal list-inside space-y-1 text-sky-900/90 leading-relaxed">
                          {steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ol>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                            {t("アカウント種別", "Account Type")}
                          </label>
                          <select
                            value={formAccountType}
                            onChange={(e) =>
                              setFormAccountType(e.target.value as AccountType)
                            }
                            className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="personal_test">
                              {t("Personal Test（個人テスト用）", "Personal Test")}
                            </option>
                            <option value="company">
                              {t("Company（会社本番用）", "Company")}
                            </option>
                            <option value="sandbox">Sandbox</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                            {t("表示名 / アカウント名 *", "Display / Account Name *")}
                          </label>
                          <input
                            type="text"
                            autoComplete="off"
                            value={formAccountName}
                            onChange={(e) => setFormAccountName(e.target.value)}
                            placeholder={t("例: My Personal Test", "e.g. My Personal Test")}
                            className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                          Account ID / Author URN
                        </label>
                        <input
                          type="text"
                          name={`account-id-${platform}`}
                          autoComplete="off"
                          value={formAccountId}
                          onChange={(e) => setFormAccountId(e.target.value)}
                          placeholder={ACCOUNT_ID_PLACEHOLDER[platform][locale]}
                          className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                            {t(
                              "Access Token（AES-256-GCMで暗号化保存）",
                              "Access Token (Encrypted with AES-256-GCM)"
                            )}
                          </label>
                          <input
                            type="password"
                            name={`api-access-token-${platform}`}
                            autoComplete="new-password"
                            value={formToken}
                            onChange={(e) => setFormToken(e.target.value)}
                            placeholder={
                              conn.hasToken
                                ? t("変更する場合のみ入力（保存済み）", "Leave blank to keep saved token")
                                : t("Bearer Token を貼り付け", "Paste Access Token")
                            }
                            className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                            {t("有効期限（任意）", "Expiry Date (Optional)")}
                          </label>
                          <input
                            type="date"
                            value={formExpiresAt}
                            onChange={(e) => setFormExpiresAt(e.target.value)}
                            className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingPlatform(null)}
                          className="px-3 py-1.5 rounded-md border border-zinc-300 bg-white text-xs text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                        >
                          {t("キャンセル", "Cancel")}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => saveConnection(platform)}
                          className="px-3 py-1.5 rounded-md bg-zinc-900 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
                        >
                          {isBusy
                            ? t("保存中...", "Saving...")
                            : t("暗号化して保存", "Encrypt & Save")}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </section>
      )}

      {/* Recent Publish Logs */}
      <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Recent Publish Logs
            </h2>
            <p className="text-xs text-zinc-500">
              {t(
                "直近の即時配信・予約実行・エラー履歴です。",
                "Recent immediate publishes, scheduled runs, and error logs."
              )}
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-400">
            {logs.length} {t("件", "logs")}
          </span>
        </div>

        {logs.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500">
            {t(
              "まだ配信ログはありません。レビュー画面の「Publish Now」からテストできます。",
              'No publish logs yet. Try clicking "Publish Now" in Review Studio.'
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t("日時", "Date")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("キャンペーン", "Campaign")}</th>
                  <th className="px-4 py-2.5 font-medium">SNS</th>
                  <th className="px-4 py-2.5 font-medium">Mode</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">{t("結果 / エラー", "Result / Error")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-zinc-50/60">
                    <td className="px-4 py-2.5 font-mono text-zinc-500 whitespace-nowrap">
                      {new Date(log.executedAt).toLocaleString("ja-JP")}
                    </td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/campaigns/${log.campaignId}?platform=${log.platform}`}
                        className="font-medium text-zinc-900 hover:underline"
                      >
                        {log.campaignTitle}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 font-medium">
                      {PLATFORM_SPECS[log.platform].shortLabel}
                    </td>
                    <td className="px-4 py-2.5 uppercase text-[10px] font-mono text-zinc-500">
                      {log.mode}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-medium uppercase border",
                          log.status === "published"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-red-50 text-red-700 border-red-200"
                        )}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 max-w-xs truncate">
                      {log.status === "published" && log.externalPostUrl ? (
                        log.externalPostUrl.startsWith("/") ? (
                          <Link
                            href={log.externalPostUrl}
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-indigo-700 hover:underline"
                          >
                            {log.externalPostId}
                            <ExternalLink className="w-3 h-3 opacity-70" />
                          </Link>
                        ) : (
                          <a
                            href={log.externalPostUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-700 hover:underline"
                          >
                            {log.externalPostId}
                            <ExternalLink className="w-3 h-3 opacity-60" />
                          </a>
                        )
                      ) : (
                        <span className="text-red-700">
                          {log.errorMessage ?? "Error"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Team Audit Log */}
      <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              Team Audit Log
            </h2>
            <p className="text-xs text-zinc-500">
              {t(
                "承認・配信・連携変更などのチーム操作履歴（最新50件）です。",
                "Latest 50 team actions including approvals, publishes, and connection updates."
              )}
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-400">
            {Math.min(auditLogs.length, 50)} {t("件", "entries")}
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500">
            {t(
              "まだ監査ログはありません。",
              "No audit log entries yet."
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t("日時", "Date")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("実行者", "Actor")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("操作", "Action")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("対象", "Target")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("概要", "Summary")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {auditLogs.slice(0, 50).map((entry) => (
                  <tr key={entry.id} className="hover:bg-zinc-50/60">
                    <td className="px-4 py-2.5 font-mono text-zinc-500 whitespace-nowrap">
                      {new Date(entry.createdAt).toLocaleString("ja-JP")}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-800 whitespace-nowrap">
                      {entry.actor}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium font-mono bg-zinc-100 border border-zinc-200 text-zinc-700">
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                      {entry.targetId
                        ? `${entry.targetType}:${entry.targetId}`
                        : entry.targetType}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-700 max-w-md truncate">
                      {entry.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
