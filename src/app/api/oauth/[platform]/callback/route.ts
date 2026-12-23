import { NextResponse, type NextRequest } from "next/server";
import { encryptToken } from "@/lib/crypto";
import {
  getOAuthCredentials,
  isSupportedOAuthPlatform,
} from "@/lib/oauth-config";
import { upsertConnection } from "@/lib/publish-store";

function redirectWithStatus(
  request: NextRequest,
  cookieName: string,
  params: Record<string, string>
) {
  const url = new URL("/settings/connections", request.url);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const response = NextResponse.redirect(url);
  response.cookies.set(cookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  const cookieName = `oauth_state_${platform}`;

  if (!isSupportedOAuthPlatform(platform)) {
    return redirectWithStatus(request, cookieName, {
      oauthError: "invalid_platform",
    });
  }

  const errorParam = request.nextUrl.searchParams.get("error");
  if (errorParam) {
    return redirectWithStatus(request, cookieName, {
      oauthError: errorParam,
      platform,
    });
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const rawCookie = request.cookies.get(cookieName)?.value;

  if (!code || !state || !rawCookie) {
    return redirectWithStatus(request, cookieName, {
      oauthError: "invalid_state",
      platform,
    });
  }

  let saved: { state?: string; codeVerifier?: string } = {};
  try {
    saved = JSON.parse(rawCookie) as { state?: string; codeVerifier?: string };
  } catch {
    return redirectWithStatus(request, cookieName, {
      oauthError: "invalid_state",
      platform,
    });
  }

  if (!saved.state || saved.state !== state) {
    return redirectWithStatus(request, cookieName, {
      oauthError: "state_mismatch",
      platform,
    });
  }

  const creds = getOAuthCredentials(platform);
  if (!creds) {
    return redirectWithStatus(request, cookieName, {
      oauthError: "missing_env",
      platform,
    });
  }

  const redirectUri = `${request.nextUrl.origin}/api/oauth/${platform}/callback`;

  try {
    if (platform === "facebook" || platform === "instagram") {
      // 1. Exchange code for short-lived user token
      const tokenUrl = new URL(
        "https://graph.facebook.com/v21.0/oauth/access_token"
      );
      tokenUrl.searchParams.set("client_id", creds.clientId);
      tokenUrl.searchParams.set("redirect_uri", redirectUri);
      tokenUrl.searchParams.set("client_secret", creds.clientSecret);
      tokenUrl.searchParams.set("code", code);

      const tokenRes = await fetch(tokenUrl);
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        error?: { message?: string };
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        return redirectWithStatus(request, cookieName, {
          oauthError: tokenJson.error?.message ?? "meta_token_exchange_failed",
          platform,
        });
      }

      // 2. Exchange for long-lived user token (~60 days)
      const llUrl = new URL(
        "https://graph.facebook.com/v21.0/oauth/access_token"
      );
      llUrl.searchParams.set("grant_type", "fb_exchange_token");
      llUrl.searchParams.set("client_id", creds.clientId);
      llUrl.searchParams.set("client_secret", creds.clientSecret);
      llUrl.searchParams.set("fb_exchange_token", tokenJson.access_token);

      const llRes = await fetch(llUrl);
      const llJson = (await llRes.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
      };
      const userAccessToken = llJson.access_token ?? tokenJson.access_token;

      // 3. Fetch Pages (and linked Instagram Business Account if IG)
      const fields =
        platform === "instagram"
          ? "id,name,access_token,instagram_business_account{id,username}"
          : "id,name,access_token";
      const pagesRes = await fetch(
        `https://graph.facebook.com/v21.0/me/accounts?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(userAccessToken)}`
      );
      const pagesJson = (await pagesRes.json().catch(() => ({}))) as {
        data?: Array<{
          id: string;
          name: string;
          access_token?: string;
          instagram_business_account?: { id: string; username?: string };
        }>;
        error?: { message?: string };
      };

      if (!pagesRes.ok || !pagesJson.data?.length) {
        return redirectWithStatus(request, cookieName, {
          oauthError: pagesJson.error?.message ?? "no_meta_pages_found",
          platform,
        });
      }

      if (platform === "facebook") {
        const page = pagesJson.data[0];
        if (!page.access_token) {
          return redirectWithStatus(request, cookieName, {
            oauthError: "missing_page_token",
            platform,
          });
        }
        await upsertConnection("facebook", {
          status: "connected",
          accountType: "company",
          accountName: page.name,
          externalAccountId: page.id,
          accessTokenEnc: encryptToken(page.access_token),
          expiresAt: null,
        });
      } else {
        const pageWithIg = pagesJson.data.find(
          (p) => p.instagram_business_account?.id
        );
        if (!pageWithIg?.instagram_business_account?.id || !pageWithIg.access_token) {
          return redirectWithStatus(request, cookieName, {
            oauthError: "no_ig_business_account",
            platform,
          });
        }
        const ig = pageWithIg.instagram_business_account;
        await upsertConnection("instagram", {
          status: "connected",
          accountType: "company",
          accountName: ig.username ? `@${ig.username}` : pageWithIg.name,
          externalAccountId: ig.id,
          accessTokenEnc: encryptToken(pageWithIg.access_token),
          expiresAt: null,
        });
      }

      return redirectWithStatus(request, cookieName, {
        oauthSuccess: platform,
      });
    }

    if (platform === "linkedin") {
      const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
        }),
      });
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error_description?: string;
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        return redirectWithStatus(request, cookieName, {
          oauthError: tokenJson.error_description ?? "linkedin_token_failed",
          platform,
        });
      }

      const infoRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const infoJson = (await infoRes.json().catch(() => ({}))) as {
        sub?: string;
        name?: string;
      };
      if (!infoRes.ok || !infoJson.sub) {
        return redirectWithStatus(request, cookieName, {
          oauthError: "linkedin_userinfo_failed",
          platform,
        });
      }

      const expiresAt = tokenJson.expires_in
        ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
        : null;

      await upsertConnection("linkedin", {
        status: "connected",
        accountType: "personal_test",
        accountName: infoJson.name ?? "LinkedIn Account",
        externalAccountId: `urn:li:person:${infoJson.sub}`,
        accessTokenEnc: encryptToken(tokenJson.access_token),
        refreshTokenEnc: tokenJson.refresh_token
          ? encryptToken(tokenJson.refresh_token)
          : null,
        expiresAt,
      });

      return redirectWithStatus(request, cookieName, {
        oauthSuccess: "linkedin",
      });
    }

    // X OAuth 2.0 (PKCE + Basic Auth)
    if (!saved.codeVerifier) {
      return redirectWithStatus(request, cookieName, {
        oauthError: "missing_pkce_verifier",
        platform,
      });
    }

    const basicAuth = Buffer.from(
      `${creds.clientId}:${creds.clientSecret}`
    ).toString("base64");
    const tokenRes = await fetch("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: saved.codeVerifier,
      }),
    });
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error_description?: string;
    };
    if (!tokenRes.ok || !tokenJson.access_token) {
      return redirectWithStatus(request, cookieName, {
        oauthError: tokenJson.error_description ?? "x_token_failed",
        platform,
      });
    }

    const meRes = await fetch("https://api.x.com/2/users/me", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const meJson = (await meRes.json().catch(() => ({}))) as {
      data?: { id?: string; username?: string; name?: string };
    };
    const handle = meJson.data?.username
      ? `@${meJson.data.username}`
      : meJson.data?.name ?? "X Account";
    const expiresAt = tokenJson.expires_in
      ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
      : null;

    await upsertConnection("x", {
      status: "connected",
      accountType: "personal_test",
      accountName: handle,
      externalAccountId: handle,
      accessTokenEnc: encryptToken(tokenJson.access_token),
      refreshTokenEnc: tokenJson.refresh_token
        ? encryptToken(tokenJson.refresh_token)
        : null,
      expiresAt,
    });

    return redirectWithStatus(request, cookieName, {
      oauthSuccess: "x",
    });
  } catch (err) {
    return redirectWithStatus(request, cookieName, {
      oauthError: err instanceof Error ? err.message : "oauth_callback_failed",
      platform,
    });
  }
}
