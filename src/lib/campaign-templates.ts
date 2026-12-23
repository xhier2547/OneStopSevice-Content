import type { FitMode, Platform } from "@/types/domain";

export type CampaignTemplateId =
  | "case_study"
  | "uiux_tips"
  | "team_culture"
  | "announcement";

export interface CampaignTemplate {
  id: CampaignTemplateId;
  titleJa: string;
  titleEn: string;
  descJa: string;
  descEn: string;
  defaultGoalJa: string;
  defaultGoalEn: string;
  defaultFitMode: FitMode;
  briefOutlineJa: string;
  briefOutlineEn: string;
  platformAngles: Record<Platform, { ja: string; en: string }>;
}

export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    id: "case_study",
    titleJa: "制作実績 (Case Study)",
    titleEn: "Case Study / Portfolio",
    descJa: "課題・アプローチ・成果を軸に4SNSそれぞれの視点で紹介",
    descEn: "Showcase challenge, design approach, and measurable impact",
    defaultGoalJa: "問い合わせ獲得・デザイン実績の認知向上",
    defaultGoalEn: "Generate inquiries & build portfolio credibility",
    defaultFitMode: "smart_crop",
    briefOutlineJa:
      "【課題】クライアントが抱えていたUX・デザインの課題\n【アプローチ】情報設計・UI改善・フロントエンド実装の工夫\n【成果】数値改善やユーザーからの反応",
    briefOutlineEn:
      "Challenge: What UX or product problem the client faced\nApproach: Key design system, IA, or frontend improvements\nImpact: Measurable results or user feedback",
    platformAngles: {
      linkedin: {
        ja: "ビジネス課題と定量的成果（改善率・工数削減など）を構造化してプロフェッショナルに解説",
        en: "Structure the business challenge, design decisions, and measurable ROI metrics",
      },
      x: {
        ja: "最も印象的なビフォーアフターの1点・数字に絞って短くシャープに伝える",
        en: "Highlight one sharp before/after insight or metric in a concise takeaway",
      },
      facebook: {
        ja: "クライアントとの対話プロセスや制作の裏側ストーリーを温かみのあるトーンで紹介",
        en: "Share the collaborative journey and story behind the project warmly",
      },
      instagram: {
        ja: "ビジュアルの美しさ・余白・タイポグラフィのこだわりを簡潔に添え、プロフィールリンクへ誘導",
        en: "Emphasize visual craft, typography, and layout polish; guide readers to link in bio",
      },
    },
  },
  {
    id: "uiux_tips",
    titleJa: "UI/UX Tips",
    titleEn: "UI/UX Tips & Insights",
    descJa: "実務で使えるデザインの知見や改善ポイントを発信",
    descEn: "Share practical, save-worthy design and usability tips",
    defaultGoalJa: "専門性の認知・保存・シェア獲得",
    defaultGoalEn: "Build thought leadership, saves, and shares",
    defaultFitMode: "blur_pad",
    briefOutlineJa:
      "【テーマ】今回シェアするUI/UXの小さな原則\n【よくあるNG例】ユーザーが迷う原因\n【改善ポイント】すぐに試せる具体的な調整方法",
    briefOutlineEn:
      "Topic: The core UI/UX principle\nCommon Pitfall: What confuses users\nActionable Fix: A quick improvement teams can apply today",
    platformAngles: {
      linkedin: {
        ja: "実務での意思決定理由やプロダクト成長への影響を論理的に整理し、読者へ問いかけで締める",
        en: "Explain the strategic UX reasoning and close with a thoughtful discussion prompt",
      },
      x: {
        ja: "保存・ブックマークしたくなる1行フック＋簡潔な箇条書きで端的にまとめる",
        en: "Lead with a crisp hook and scannable bullet points built for bookmarks",
      },
      facebook: {
        ja: "現場での実体験を交えながら分かりやすく噛み砕き、気軽にコメントしたくなるトーンにする",
        en: "Keep it approachable with a real studio example and invite reader comments",
      },
      instagram: {
        ja: "カルーセルで見返したくなる要点整理と、短くリズムの良いキャプションで保存を促す",
        en: "Short, rhythmic caption reinforcing visual takeaways; encourage saving the post",
      },
    },
  },
  {
    id: "team_culture",
    titleJa: "Team Culture",
    titleEn: "Team & Studio Culture",
    descJa: "チームの働き方・価値観・開発現場の空気感を共有",
    descEn: "Highlight how your team collaborates, learns, and builds",
    defaultGoalJa: "ブランド親近感の向上・採用認知",
    defaultGoalEn: "Strengthen brand warmth & attract future talent",
    defaultFitMode: "smart_crop",
    briefOutlineJa:
      "【出来事】社内のミーティング・合宿・日常のワンシーン\n【大切にしていること】alt-design-officeらしい価値観や文化\n【ひとこと】読者や未来の仲間へのメッセージ",
    briefOutlineEn:
      "Moment: A workshop, review session, or everyday studio highlight\nValue: What this shows about how we work\nNote: A welcoming message to readers or future teammates",
    platformAngles: {
      linkedin: {
        ja: "組織文化やチーム運営の工夫・学びを言語化し、信頼感ある採用ブランディングにつなげる",
        en: "Frame team rituals as engineering/design culture values for employer branding",
      },
      x: {
        ja: "等身大で軽やかなトーンで、チームの空気感が伝わる一言をシェアする",
        en: "Share a light, authentic snapshot of studio life in 1–2 short lines",
      },
      facebook: {
        ja: "メンバーの想いや人柄が伝わる温かなストーリー調で紹介する",
        en: "Tell a warm, people-first story highlighting team personalities",
      },
      instagram: {
        ja: "写真の雰囲気に寄り添うシンプルで洗練されたキャプションにする",
        en: "Minimal, aesthetic caption that lets the studio photo breathe",
      },
    },
  },
  {
    id: "announcement",
    titleJa: "お知らせ (Announcement)",
    titleEn: "Announcement / Release",
    descJa: "新サービス・登壇・採用・イベントなどの公式告知",
    descEn: "Official news, launches, events, or hiring updates",
    defaultGoalJa: "詳細ページへの誘導・リーチ最大化",
    defaultGoalEn: "Maximize awareness & drive clicks to details",
    defaultFitMode: "solid_pad",
    briefOutlineJa:
      "【告知内容】新しく発表すること\n【日時 / 対象】開催日・公開日・対象者\n【アクション】詳細URLや参加・問い合わせ方法",
    briefOutlineEn:
      "What: What is launching or happening\nWhen / Who: Date, audience, or key availability\nNext Step: Where to read more or get in touch",
    platformAngles: {
      linkedin: {
        ja: "公式ニュースの背景と意義を丁寧にまとめ、関係各社・ビジネス読者向けに誠実に案内する",
        en: "Provide clear context, strategic significance, and a direct CTA for partners",
      },
      x: {
        ja: "結論（何がいつ公開か）を冒頭1行に置き、リンク誘導まで最短で伝える",
        en: "Put the headline news in line 1 with a crisp, direct CTA link",
      },
      facebook: {
        ja: "日頃の感謝を添えつつ、重要な日時・URL・参加方法を分かりやすく整理して案内する",
        en: "Thank the community and lay out key dates, details, and links clearly",
      },
      instagram: {
        ja: "期待感が高まる洗練された導入文＋要点を簡潔にまとめ、詳細はプロフィールリンクへ誘導",
        en: "Clean, exciting hook with concise bullet details; direct readers to link in bio",
      },
    },
  },
];
