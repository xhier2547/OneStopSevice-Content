import { decryptToken, encryptToken } from "@/lib/crypto";
import { getOAuthCredentials } from "@/lib/oauth-config";
import { getConnection, upsertConnection } from "@/lib/publish-store";
import { PLATFORMS, type Platform } from "@/types/domain";

const REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface TokenRefreshOutcome {
  platform: Platform;
  status: "refreshed" | "skipped" | "expired" | "error";
  expiresAt?: string | null;
  message?: string;
}

export async function refreshPlatformToken(
  platform: Platform,
  force = false
): Promise<TokenRefreshOutcome> {
  const conn = await getConnection(platform);

  if (conn.status !== "connected" || conn.accountType === "sandbox") {
    return { platform, status: "skipped", message: "Not a live connection" };
  }

  const nowMs = Date.now();
  const expiresMs = conn.expiresAt ? new Date(conn.expiresAt).getTime() : null;
  const isExpired = expiresMs !== null && Number.isFinite(expiresMs) && expiresMs <= nowMs;
  const isExpiringSoon =
    expiresMs !== null &&
    Number.isFinite(expiresMs) &&
    expiresMs - nowMs <= REFRESH_WINDOW_MS;

  if (!force && !isExpiringSoon) {
    return { platform, status: "skipped", expiresAt: conn.expiresAt };
  }

  if (!conn.refreshTokenEnc) {
    if (isExpired) {
      await upsertConnection(platform, { status: "expired" });
      return {
        platform,
        status: "expired",
        expiresAt: conn.expiresAt,
        message: "Token expired and no refresh token is stored",
      };
    }
    return {
      platform,
      status: "skipped",
      expiresAt: conn.expiresAt,
      message: "No refresh token stored",
    };
  }

  if (platform !== "x" && platform !== "linkedin") {
    return {
      platform,
      status: "skipped",
      expiresAt: conn.expiresAt,
      message: "Automatic refresh is supported for X and LinkedIn OAuth tokens",
    };
  }

  const creds = getOAuthCredentials(platform);
  if (!creds) {
    return {
      platform,
      status: "error",
      message: `Missing OAuth credentials for ${platform}`,
    };
  }

  let refreshTokenPlain: string;
  try {
    refreshTokenPlain = decryptToken(conn.refreshTokenEnc);
  } catch {
    return {
      platform,
      status: "error",
      message: "Failed to decrypt stored refresh token",
    };
  }

  try {
    let tokenRes: Response;
    if (platform === "x") {
      const basicAuth = Buffer.from(
        `${creds.clientId}:${creds.clientSecret}`
      ).toString("base64");
      tokenRes = await fetch("https://api.x.com/2/oauth2/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${basicAuth}`,
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshTokenPlain,
        }),
      });
    } else {
      tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshTokenPlain,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
        }),
      });
    }

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error_description?: string;
      error?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      if (isExpired) {
        await upsertConnection(platform, { status: "expired" });
      }
      return {
        platform,
        status: "error",
        message:
          tokenJson.error_description ??
          tokenJson.error ??
          `Refresh failed (${tokenRes.status})`,
      };
    }

    const nextExpiresAt = tokenJson.expires_in
      ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
      : conn.expiresAt;

    await upsertConnection(platform, {
      status: "connected",
      accessTokenEnc: encryptToken(tokenJson.access_token),
      refreshTokenEnc: tokenJson.refresh_token
        ? encryptToken(tokenJson.refresh_token)
        : conn.refreshTokenEnc,
      expiresAt: nextExpiresAt,
    });

    return {
      platform,
      status: "refreshed",
      expiresAt: nextExpiresAt,
    };
  } catch (err) {
    return {
      platform,
      status: "error",
      message: err instanceof Error ? err.message : "Token refresh failed",
    };
  }
}

export async function refreshExpiringTokens(): Promise<{
  checked: number;
  refreshed: number;
  expired: number;
  errors: string[];
}> {
  let refreshed = 0;
  let expired = 0;
  const errors: string[] = [];

  for (const platform of PLATFORMS) {
    const outcome = await refreshPlatformToken(platform, false);
    if (outcome.status === "refreshed") refreshed += 1;
    if (outcome.status === "expired") expired += 1;
    if (outcome.status === "error" && outcome.message) {
      errors.push(`${platform}: ${outcome.message}`);
    }
  }

  return {
    checked: PLATFORMS.length,
    refreshed,
    expired,
    errors,
  };
}
