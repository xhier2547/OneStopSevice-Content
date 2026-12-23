import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit-store";
import { getBrandGuidelines, saveBrandGuidelines } from "@/lib/brand-store";
import { brandGuidelinesSchema } from "@/types/domain";

export async function GET() {
  try {
    const result = await getBrandGuidelines();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load brand guidelines",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = brandGuidelinesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const result = await saveBrandGuidelines(parsed.data);
    await recordAuditLog({
      action: "brand.updated",
      targetType: "brand_guidelines",
      targetId: result.data.id ?? null,
      summary: `Updated brand guidelines: ${result.data.brandName}`,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save brand guidelines",
      },
      { status: 500 }
    );
  }
}
