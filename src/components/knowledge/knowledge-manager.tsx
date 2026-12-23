"use client";

import { useEffect, useState } from "react";
import {
  BookMarked,
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  DATA_CLASSIFICATIONS,
  KNOWLEDGE_CATEGORIES,
  type DataClassification,
  type KnowledgeCategory,
  type KnowledgeItem,
} from "@/lib/knowledge-store";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/i18n/language-provider";

const CATEGORY_LABEL: Record<KnowledgeCategory, { ja: string; en: string }> = {
  marketing_playbook: {
    ja: "Marketing Playbook",
    en: "Marketing Playbook",
  },
  jp_glossary: {
    ja: "日本語用語・敬語辞書",
    en: "JP Glossary & Style",
  },
  case_study: {
    ja: "事例・実績 (Case Study)",
    en: "Case Study",
  },
  client_nda: {
    ja: "NDA・機密ワード",
    en: "Client NDA / Restricted",
  },
};

const CLASS_META: Record<
  DataClassification,
  { labelEn: string; labelJa: string; badge: string }
> = {
  approved_for_media: {
    labelEn: "Approved-for-Media",
    labelJa: "公開可 (AI参照OK)",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  internal: {
    labelEn: "Internal Only",
    labelJa: "社内限定 (AI参照不可)",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  nda_confidential: {
    labelEn: "NDA / Confidential",
    labelJa: "NDA機密 (自動ブロック)",
    badge: "bg-red-50 text-red-700 border-red-200",
  },
};

export function KnowledgeManager() {
  const { locale, t } = useLanguage();
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [source, setSource] = useState<"supabase" | "local" | "fallback">(
    "local"
  );
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<
    KnowledgeCategory | "all"
  >("all");

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<KnowledgeCategory>("jp_glossary");
  const [classification, setClassification] =
    useState<DataClassification>("approved_for_media");
  const [tagsInput, setTagsInput] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/knowledge", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = await res.json();
        if (!active) return;
        setItems(json.items ?? []);
        setSource(json.source ?? "local");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  async function refresh() {
    const res = await fetch("/api/knowledge", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setItems(json.items ?? []);
    setSource(json.source ?? "local");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const tags = tagsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          classification,
          content: content.trim(),
          tags,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error ?? t("保存に失敗しました。", "Failed to save item."),
        });
        return;
      }
      setTitle("");
      setTagsInput("");
      setContent("");
      await refresh();
      setNotice({
        type: "success",
        text: t(
          "ナレッジを登録しました。",
          "Knowledge entry saved successfully."
        ),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleChangeClassification(
    id: string,
    nextClass: DataClassification
  ) {
    const res = await fetch(`/api/knowledge/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classification: nextClass }),
    });
    if (res.ok) {
      await refresh();
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/knowledge/${id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }
  }

  const approvedCount = items.filter(
    (i) => i.classification === "approved_for_media"
  ).length;
  const internalCount = items.filter(
    (i) => i.classification === "internal"
  ).length;
  const ndaCount = items.filter(
    (i) => i.classification === "nda_confidential"
  ).length;

  const filtered =
    categoryFilter === "all"
      ? items
      : items.filter((i) => i.category === categoryFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between border-b border-zinc-200 pb-5">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Phase 6.1 &amp; 7.3 Foundation
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 inline-flex items-center gap-2">
            <BookMarked className="w-6 h-6 text-zinc-800" />
            {t(
              "Knowledge Base & NDA Classification",
              "Knowledge Base & NDA Classification"
            )}
          </h1>
          <p className="text-sm text-zinc-600 max-w-2xl">
            {t(
              "Marketing・日本語のナレッジを管理します。AI生成へ自動反映されるのは「Approved-for-Media」のみ。NDA機密に指定したタイトル・タグは投稿前に自動スキャンでブロックされます。",
              "Manage Marketing & Japanese guidelines with data safety labels. Only Approved-for-Media items are sent to AI generation; NDA titles & tags are automatically scanned before publishing."
            )}
          </p>
        </div>
        <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-600 self-start md:self-auto">
          Source: {source}
        </span>
      </header>

      {/* Classification summary strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start justify-between">
          <div>
            <div className="text-xs font-semibold text-emerald-800">
              Approved-for-Media
            </div>
            <div className="text-2xl font-bold text-emerald-950 mt-1">
              {approvedCount}
            </div>
            <p className="text-[11px] text-emerald-800/80 mt-0.5">
              {t("AIプロンプトへ自動参照OK", "Safe for AI copy context")}
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-emerald-700" />
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start justify-between">
          <div>
            <div className="text-xs font-semibold text-amber-800">
              Internal Only
            </div>
            <div className="text-2xl font-bold text-amber-950 mt-1">
              {internalCount}
            </div>
            <p className="text-[11px] text-amber-800/80 mt-0.5">
              {t("社内参照のみ（AI送信なし）", "Excluded from AI prompts")}
            </p>
          </div>
          <Lock className="w-5 h-5 text-amber-700" />
        </div>

        <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 flex items-start justify-between">
          <div>
            <div className="text-xs font-semibold text-red-800">
              NDA / Confidential
            </div>
            <div className="text-2xl font-bold text-red-950 mt-1">
              {ndaCount}
            </div>
            <p className="text-[11px] text-red-800/80 mt-0.5">
              {t(
                "AI送信禁止 & 投稿前リーク監視",
                "Blocked from AI & scanned before publish"
              )}
            </p>
          </div>
          <ShieldAlert className="w-5 h-5 text-red-700" />
        </div>
      </section>

      {notice && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm",
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          )}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Add new knowledge entry */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-zinc-900">
          {t("ナレッジ / NDAワードを追加", "Add Knowledge / NDA Entry")}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t(
              "タイトル（例: クライアントA社 / 敬語ルール）",
              "Title (e.g. Client Alpha / JP Glossary)"
            )}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-xs"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-xs bg-white"
          >
            {KNOWLEDGE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {locale === "en" ? CATEGORY_LABEL[cat].en : CATEGORY_LABEL[cat].ja}
              </option>
            ))}
          </select>
          <select
            value={classification}
            onChange={(e) =>
              setClassification(e.target.value as DataClassification)
            }
            className="rounded-lg border border-zinc-300 px-3 py-2 text-xs bg-white"
          >
            {DATA_CLASSIFICATIONS.map((cls) => (
              <option key={cls} value={cls}>
                {locale === "en" ? CLASS_META[cls].labelEn : CLASS_META[cls].labelJa}
              </option>
            ))}
          </select>
        </div>

        <input
          type="text"
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          placeholder={t(
            "タグ（カンマ区切り / NDA機密の場合は検出したい社名・案件名を入力）",
            "Tags (comma-separated — for NDA entries, list client/project names to scan)"
          )}
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
        />

        <textarea
          rows={3}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t(
            "内容を入力してください...",
            "Enter style rule, marketing insight, public case study summary, or NDA note..."
          )}
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs leading-relaxed"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {t("追加する", "Add Entry")}
          </button>
        </div>
      </form>

      {/* Filter pills & List */}
      <section className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={cn(
              "px-3 py-1 rounded-full text-xs font-medium border cursor-pointer",
              categoryFilter === "all"
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
            )}
          >
            {t("すべて", "All")} ({items.length})
          </button>
          {KNOWLEDGE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-medium border cursor-pointer",
                categoryFilter === cat
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
              )}
            >
              {locale === "en" ? CATEGORY_LABEL[cat].en : CATEGORY_LABEL[cat].ja}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-sm text-zinc-500">
            {t("読み込み中です...", "Loading knowledge base...")}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((item) => {
              const cls = CLASS_META[item.classification];
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-medium text-zinc-500 uppercase">
                        {locale === "en"
                          ? CATEGORY_LABEL[item.category].en
                          : CATEGORY_LABEL[item.category].ja}
                      </span>
                      <h3 className="text-sm font-semibold text-zinc-900 truncate">
                        {item.title}
                      </h3>
                    </div>
                    <span
                      className={cn(
                        "text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0",
                        cls.badge
                      )}
                    >
                      {locale === "en" ? cls.labelEn : cls.labelJa}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600 leading-relaxed flex-1">
                    {item.content}
                  </p>

                  {item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 font-mono"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                    <select
                      value={item.classification}
                      onChange={(e) =>
                        handleChangeClassification(
                          item.id,
                          e.target.value as DataClassification
                        )
                      }
                      className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[10px] text-zinc-700"
                    >
                      {DATA_CLASSIFICATIONS.map((c) => (
                        <option key={c} value={c}>
                          {locale === "en"
                            ? CLASS_META[c].labelEn
                            : CLASS_META[c].labelJa}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
