import { NextResponse } from "next/server";
import { z } from "zod";
import { appendBrandExample } from "@/lib/brand-store";
import { PLATFORMS } from "@/types/domain";

const exampleSchema = z.object({
  platform: z.enum(PLATFORMS),
  caption: z.string().trim().min(5).max(3000),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = exampleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await appendBrandExample(
      parsed.data.platform,
      parsed.data.caption
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save brand example",
      },
      { status: 500 }
    );
  }
}
