import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  OUTPUT_LANGUAGES,
  PLATFORMS,
  type PlatformPost,
} from "@/types/domain";
import { generatePlatformCopies } from "@/lib/ai/gemini";
import { recordAuditLog } from "@/lib/audit-store";
import { getBrandGuidelines } from "@/lib/brand-store";
import { saveCampaignBundle } from "@/lib/campaign-store";
import { TONE_4E_MODES } from "@/lib/japanese-marketing";
import {
  getApprovedKnowledgeContext,
  getNdaRestrictedTerms,
} from "@/lib/knowledge-store";
import { sendTeamNotification } from "@/lib/notifier";
import { scanCaptionForLeaks } from "@/lib/security-scanner";

const intakeBodySchema = z.object({
  title: z.string().trim().min(1, "title is required").max(200),
  brief: z.string().trim().min(1, "brief is required").max(5000),
  goal: z.string().trim().max(500).optional(),
  targetUrl: z.string().trim().url().optional(),
  platforms: z.array(z.enum(PLATFORMS)).min(1).max(PLATFORMS.length).optional(),
  tone4E: z.enum(TONE_4E_MODES).optional(),
  outputLanguage: z.enum(OUTPUT_LANGUAGES).optional(),
  requester: z.string().trim().max(120).optional(),
});

function verifyBearerToken(
  authHeader: string | null,
  expectedKey: string
): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedKey, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.INTAKE_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "INTAKE_API_KEY is not configured" },
      { status: 503 }
    );
  }

  if (!verifyBearerToken(request.headers.get("authorization"), apiKey)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = intakeBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const {
    title,
    brief,
    goal,
    targetUrl,
    platforms,
    tone4E,
    outputLanguage,
    requester,
  } = parsed.data;

  const ndaTerms = await getNdaRestrictedTerms();
  const scanText = `${title}\n${brief}`;
  const findings = scanCaptionForLeaks(scanText, ndaTerms);
  const blockingFindings = findings.filter(
    (f) => f.type === "nda_term" || f.type === "internal_url"
  );

  if (blockingFindings.length > 0) {
    return NextResponse.json(
      {
        error: "Blocked by NDA / Internal URL security guardrail",
        findings: blockingFindings,
      },
      { status: 422 }
    );
  }

  const enabledPlatforms = platforms ?? [...PLATFORMS];
  const resolvedLanguage = outputLanguage ?? "auto";

  const [{ data: guidelines }, approvedKnowledge] = await Promise.all([
    getBrandGuidelines(),
    getApprovedKnowledgeContext(6),
  ]);

  const copyResult = await generatePlatformCopies({
    title,
    rawBriefJp: brief,
    campaignGoal: goal,
    targetUrl,
    enabledPlatforms,
    guidelines,
    outputLanguage: resolvedLanguage,
    approvedKnowledge,
    tone4E,
  });

  const now = new Date().toISOString();
  const campaignId = randomUUID();
  const actor = requester || "chatgpt-intake";

  const platformPosts: PlatformPost[] = PLATFORMS.map((platform) => {
    const generated = copyResult.results[platform];
    return {
      id: randomUUID(),
      campaignId,
      platform,
      enabled: enabledPlatforms.includes(platform),
      generatedCaptionJp: generated.captionJp,
      editedCaptionJp: generated.captionJp,
      hashtags: generated.hashtags,
      scheduledAt: null,
      approvedAt: null,
      publishStatus: "pending",
      externalPostId: null,
      externalPostUrl: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    };
  });

  await saveCampaignBundle({
    campaign: {
      id: campaignId,
      title,
      rawBriefJp: brief,
      campaignGoal: goal ?? null,
      targetUrl: targetUrl ?? null,
      postType: "single_image",
      outputLanguage: resolvedLanguage,
      status: "in_review",
      createdBy: actor,
      createdAt: now,
      updatedAt: now,
    },
    mediaAssets: [],
    platformPosts,
    mediaVariants: [],
  });

  await recordAuditLog({
    actor,
    action: "intake.created",
    targetType: "campaign",
    targetId: campaignId,
    summary: `Intake draft created for review: "${title}" (${enabledPlatforms.join(", ")})`,
  });

  const origin = request.nextUrl.origin;
  const reviewUrl = `/campaigns/${campaignId}`;

  void sendTeamNotification({
    type: "intake",
    title: `New Intake Draft: ${title}`,
    message: `Submitted by ${actor} for platforms: ${enabledPlatforms.join(", ")}. Status: in_review.`,
    url: `${origin}${reviewUrl}`,
  });

  return NextResponse.json(
    {
      campaignId,
      status: "in_review",
      reviewUrl,
      aiSource: copyResult.aiSource,
    },
    { status: 201 }
  );
}
