import { PLATFORMS, type Platform } from "@/types/domain";

export function isSupportedOAuthPlatform(value: string): value is Platform {
  return (PLATFORMS as readonly string[]).includes(value);
}

export function getOAuthCredentials(platform: Platform): {
  clientId: string;
  clientSecret: string;
} | null {
  switch (platform) {
    case "facebook":
    case "instagram": {
      const clientId = process.env.META_APP_ID?.trim();
      const clientSecret = process.env.META_APP_SECRET?.trim();
      if (!clientId || !clientSecret) return null;
      return { clientId, clientSecret };
    }
    case "linkedin": {
      const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
      const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
      if (!clientId || !clientSecret) return null;
      return { clientId, clientSecret };
    }
    case "x": {
      const clientId = process.env.X_CLIENT_ID?.trim();
      const clientSecret = process.env.X_CLIENT_SECRET?.trim();
      if (!clientId || !clientSecret) return null;
      return { clientId, clientSecret };
    }
  }
}

export function getOAuthConfiguredMap(): Record<Platform, boolean> {
  return {
    linkedin: Boolean(getOAuthCredentials("linkedin")),
    x: Boolean(getOAuthCredentials("x")),
    facebook: Boolean(getOAuthCredentials("facebook")),
    instagram: Boolean(getOAuthCredentials("instagram")),
  };
}
