import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  getOAuthCredentials,
  isSupportedOAuthPlatform,
} from "@/lib/oauth-config";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  const settingsUrl = new URL("/settings/connections", request.url);

  if (!isSupportedOAuthPlatform(platform)) {
    settingsUrl.searchParams.set("oauthError", "invalid_platform");
    return NextResponse.redirect(settingsUrl);
  }

  const creds = getOAuthCredentials(platform);
  if (!creds) {
    settingsUrl.searchParams.set("oauthError", "missing_env");
    settingsUrl.searchParams.set("platform", platform);
    return NextResponse.redirect(settingsUrl);
  }

  const state = randomBytes(16).toString("hex");
  const redirectUri = `${request.nextUrl.origin}/api/oauth/${platform}/callback`;
  const cookiePayload: { state: string; codeVerifier?: string } = { state };

  let authorizeUrl: URL;

  if (platform === "facebook") {
    authorizeUrl = new URL("https://www.facebook.com/v21.0/dialog/oauth");
    authorizeUrl.searchParams.set("client_id", creds.clientId);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set(
      "scope",
      "pages_show_list,pages_read_engagement,pages_manage_posts"
    );
  } else if (platform === "instagram") {
    authorizeUrl = new URL("https://www.facebook.com/v21.0/dialog/oauth");
    authorizeUrl.searchParams.set("client_id", creds.clientId);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set(
      "scope",
      "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement"
    );
  } else if (platform === "linkedin") {
    authorizeUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", creds.clientId);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("scope", "openid profile w_member_social");
  } else {
    // X OAuth 2.0 with PKCE
    const codeVerifier = randomBytes(32).toString("base64url");
    const codeChallenge = createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");
    cookiePayload.codeVerifier = codeVerifier;

    authorizeUrl = new URL("https://twitter.com/i/oauth2/authorize");
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", creds.clientId);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set(
      "scope",
      "tweet.read tweet.write users.read media.write offline.access"
    );
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
  }

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(
    `oauth_state_${platform}`,
    JSON.stringify(cookiePayload),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 600,
    }
  );
  return response;
}
