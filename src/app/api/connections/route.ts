import { NextResponse } from "next/server";
import { getOAuthConfiguredMap } from "@/lib/oauth-config";
import {
  listConnections,
  listPublishLogs,
  toSafeConnection,
} from "@/lib/publish-store";
import { getPublishMode } from "@/lib/publishers";

export async function GET() {
  const [connections, logs] = await Promise.all([
    listConnections(),
    listPublishLogs(30),
  ]);

  return NextResponse.json({
    publishMode: getPublishMode(),
    connections: connections.map(toSafeConnection),
    logs,
    oauthConfigured: getOAuthConfiguredMap(),
  });
}
