import type { BrandGuidelines } from "@/types/domain";

export const DEFAULT_BRAND_GUIDELINES_ID = "00000000-0000-0000-0000-000000000001";

export const DEFAULT_BRAND_GUIDELINES: BrandGuidelines = {
  id: DEFAULT_BRAND_GUIDELINES_ID,
  brandName: "alt-design-office.tech",
  brandDescriptionJp:
    "デジタルプロダクトのUI/UXデザイン、ブランディング、フロントエンド開発を手がけるデザイン＆テクノロジーオフィス。美しさと実用性を両立し、クライアントの課題解決に寄り添うクリエイティブを提供します。",
  coreToneRulesJp:
    "誠実で洗練された言葉遣いを心がけ、過度な誇張表現や煽り文句は使わない。専門用語は分かりやすく噛み砕き、デザインとテクノロジーへの情熱が自然に伝わるトーンを維持する。",
  ngWords: ["絶対", "業界No.1", "最強", "今すぐ買わないと損", "爆売れ"],
  brandColors: {
    primary: "#18181b",
    background: "#f4f4f5",
  },
  platformRules: {
    linkedin: {
      label: "LinkedIn",
      politenessLevel: "ビジネス・丁寧語（です・ます）",
      toneInstructionsJp:
        "プロフェッショナルで信頼感のある語り口。デザインや開発の背景にある思考プロセス、学び、ビジネスへの価値を構造化して伝える。冒頭2〜3行で関心を引くフックを置く。",
      hashtagMin: 3,
      hashtagMax: 5,
      defaultHashtags: ["#UIUX", "#プロダクトデザイン", "#Web開発", "#altdesignoffice"],
      ctaRuleJp: "記事リンクや問い合わせへの自然な導線、または読者への問いかけで締める。",
      examplePosts: [
        "UI改善は「見た目を新しくすること」ではなく、ユーザーが迷わず目的を達成できる動線を設計することから始まります。\n\n今回のリニューアルでは、オンボーディング離脱率の原因をヒアリングと行動ログから特定し、情報設計をゼロから見直しました。\n\n皆さんのプロダクトでは、最初に改善したい画面はどこですか？",
      ],
    },
    x: {
      label: "X (Twitter)",
      politenessLevel: "簡潔・スマート（丁寧寄りカジュアル）",
      toneInstructionsJp:
        "1投稿1メッセージで短くキレよくまとめる。全角140文字（280ウェイト）以内に必ず収め、適度な改行で視認性を高める。",
      hashtagMin: 1,
      hashtagMax: 2,
      defaultHashtags: ["#デザイン", "#UIUX"],
      ctaRuleJp: "URLを含める場合は23ウェイトとして計算し、簡潔な一言＋リンクで締める。",
      examplePosts: [
        "良いUIは説明がいらない。\n\n今回の制作ではボタンの文言と余白を整理しただけで、迷いのない体験に変わりました。\n\n細部の積み重ねが使い心地を決めます。#UIUX",
      ],
    },
    facebook: {
      label: "Facebook",
      politenessLevel: "丁寧＋親しみやすい（です・ます）",
      toneInstructionsJp:
        "チームの人柄や制作ストーリーが伝わる温かみのあるトーン。背景や想いを丁寧に紹介し、読み手が気軽に反応できる文章にする。",
      hashtagMin: 2,
      hashtagMax: 4,
      defaultHashtags: ["#altdesignoffice", "#Webデザイン", "#制作実績"],
      ctaRuleJp: "プロジェクト詳細ページやお問い合わせへのURLを分かりやすく案内する。",
      examplePosts: [
        "こんにちは、alt-design-office.techです。\n\n新しい制作実績を公開しました。クライアントの皆様と何度も対話を重ね、ブランドらしさと使いやすさを大切にしたサイトに仕上がっています。\n\nぜひ詳細をご覧ください。",
      ],
    },
    instagram: {
      label: "Instagram",
      politenessLevel: "世界観重視・ビジュアルファースト",
      toneInstructionsJp:
        "ビジュアルの世界観を引き立てる簡潔で余白のある表現。1行目で興味を引き、箇条書きや改行でリズムよく読ませる。ハッシュタグは日本語と英語を混ぜて末尾にまとめる。",
      hashtagMin: 5,
      hashtagMax: 10,
      defaultHashtags: [
        "#altdesignoffice",
        "#uiuxdesign",
        "#webdesign",
        "#プロダクトデザイン",
        "#デザインスタジオ",
        "#クリエイティブ",
      ],
      ctaRuleJp:
        "キャプション内のURLはタップできないため、「詳細はプロフィールのリンクからご覧ください。」のように誘導する。",
      examplePosts: [
        "静かな余白が、情報の輪郭をつくる。\n\n最新プロダクトのUIコンセプト。\n視線誘導とタイポグラフィのバランスにこだわりました。\n\n詳細はプロフィールのリンクから。",
      ],
    },
  },
};
