import { NextResponse } from "next/server";
import { refreshExpiringTokens } from "@/lib/oauth-refresh";
import { runDueScheduledPosts } from "@/lib/publishers";

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return true;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tokenRefresh = await refreshExpiringTokens();
  const summary = await runDueScheduledPosts();
  return NextResponse.json({ data: { ...summary, tokenRefresh } });
}

export async function POST() {
  const tokenRefresh = await refreshExpiringTokens();
  const summary = await runDueScheduledPosts();
  return NextResponse.json({ data: { ...summary, tokenRefresh } });
}
