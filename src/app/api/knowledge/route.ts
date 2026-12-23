import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit-store";
import {
  createKnowledgeItem,
  DATA_CLASSIFICATIONS,
  getNdaRestrictedTerms,
  KNOWLEDGE_CATEGORIES,
  listKnowledgeItems,
} from "@/lib/knowledge-store";

const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  category: z.enum(KNOWLEDGE_CATEGORIES),
  classification: z.enum(DATA_CLASSIFICATIONS),
  content: z.string().trim().min(1).max(4000),
  tags: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

export async function GET() {
  const [{ items, source }, ndaTerms] = await Promise.all([
    listKnowledgeItems(),
    getNdaRestrictedTerms(),
  ]);
  return NextResponse.json({ items, source, ndaTerms });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await createKnowledgeItem(parsed.data);
    await recordAuditLog({
      action: "knowledge.created",
      targetType: "knowledge_item",
      targetId: result.item.id,
      summary: `Added [${result.item.classification}] ${result.item.title}`,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create knowledge item",
      },
      { status: 500 }
    );
  }
}
