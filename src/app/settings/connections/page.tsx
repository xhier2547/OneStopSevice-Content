import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ConnectionsManager } from "@/components/settings/connections-manager";
import { BilingualText } from "@/components/i18n/language-provider";

export default function ConnectionsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2 border-b border-zinc-200 pb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <BilingualText ja="Dashboard に戻る" en="Back to Dashboard" />
        </Link>
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Platform Connections &amp; Publishing
          </h1>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
            Phase 4 Active
          </span>
        </div>
        <p className="text-sm text-zinc-600 max-w-2xl">
          <BilingualText
            ja="LinkedIn・X・Facebook・Instagram のテスト用個人アカウント／会社アカウントの接続、スケジューラ手動実行、および配信ログを管理します。"
            en="Manage personal test or company accounts for LinkedIn, X, Facebook, and Instagram, trigger scheduled posts, and inspect publish logs."
          />
        </p>
      </header>

      <ConnectionsManager />
    </div>
  );
}
