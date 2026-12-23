import { NextResponse } from "next/server";
import { listAuditLogs } from "@/lib/audit-store";

export async function GET() {
  const { logs, source } = await listAuditLogs(50);
  return NextResponse.json({ logs, source });
}
