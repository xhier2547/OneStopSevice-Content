import { NextResponse } from "next/server";
import { runDueScheduledPosts } from "@/lib/publishers";

export async function POST() {
  const summary = await runDueScheduledPosts();
  return NextResponse.json({ data: summary });
}
