import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DATA_CLASSIFICATIONS,
  deleteKnowledgeItem,
  KNOWLEDGE_CATEGORIES,
  updateKnowledgeItem,
} from "@/lib/knowledge-store";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: z.enum(KNOWLEDGE_CATEGORIES).optional(),
  classification: z.enum(DATA_CLASSIFICATIONS).optional(),
  content: z.string().trim().min(1).max(4000).optional(),
  tags: z.array(z.string().trim().min(1)).max(20).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updated = await updateKnowledgeItem(id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }
  return NextResponse.json({ item: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ok = await deleteKnowledgeItem(id);
  if (!ok) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
