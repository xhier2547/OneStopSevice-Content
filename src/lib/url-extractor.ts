const MAX_HTML_BYTES = 1024 * 1024; // 1MB cap
const MAX_BODY_CHARS = 4000;
const FETCH_TIMEOUT_MS = 8000;
const USER_AGENT = "alt-design-office-content-hub/1.0";

export interface ExtractedUrlContent {
  url: string;
  title: string;
  description: string;
  bodyText: string;
}

function isPrivateIpv4(hostname: string): string | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return null;

  const octets = match.slice(1).map((part) => Number(part));
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return null;
  }

  const [a, b] = octets;
  if (a === 0) return "0.0.0.0/8 (unspecified address)";
  if (a === 10) return "10.0.0.0/8 (private network)";
  if (a === 127) return "127.0.0.0/8 (loopback address)";
  if (a === 169 && b === 254) return "169.254.0.0/16 (link-local address)";
  if (a === 172 && b >= 16 && b <= 31) {
    return "172.16.0.0/12 (private network)";
  }
  if (a === 192 && b === 168) return "192.168.0.0/16 (private network)";

  return null;
}

export function validatePublicHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid URL format. Please provide a valid http(s) URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Blocked URL protocol "${parsed.protocol}". Only http: and https: URLs are allowed.`
    );
  }

  const rawHost = parsed.hostname.toLowerCase();
  const host = rawHost.replace(/^\[|\]$/g, "");

  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local")
  ) {
    throw new Error(
      `Blocked internal hostname "${parsed.hostname}" (SSRF protection).`
    );
  }

  const privateRange = isPrivateIpv4(host);
  if (privateRange) {
    throw new Error(
      `Blocked private IPv4 address "${parsed.hostname}" (${privateRange}) (SSRF protection).`
    );
  }

  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ");
}

function extractTitle(html: string): string {
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch?.[1]) {
    const cleaned = decodeHtmlEntities(
      titleMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    );
    if (cleaned) return cleaned;
  }

  const ogTitle = extractMetaContent(html, "property", "og:title");
  if (ogTitle) return ogTitle;

  return "";
}

function extractMetaContent(
  html: string,
  attrName: "name" | "property",
  targetValue: string
): string {
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const targetLower = targetValue.toLowerCase();

  for (const tag of metaTags) {
    const attrRegex = new RegExp(
      `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
      "i"
    );
    const attrMatch = attrRegex.exec(tag);
    const value = (attrMatch?.[1] ?? attrMatch?.[2] ?? attrMatch?.[3] ?? "")
      .trim()
      .toLowerCase();

    if (value !== targetLower) continue;

    const contentRegex =
      /\bcontent\s*=\s*(?:"([\s\S]*?)"|'([\s\S]*?)'|([^\s>]+))/i;
    const contentMatch = contentRegex.exec(tag);
    const content =
      contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3] ?? "";
    if (content.trim()) {
      return decodeHtmlEntities(content.replace(/\s+/g, " ").trim());
    }
  }

  return "";
}

function extractBodyText(html: string): string {
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const source = bodyMatch?.[1] ?? html;

  const stripped = source
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  const decoded = decodeHtmlEntities(stripped);
  const collapsed = decoded.replace(/\s+/g, " ").trim();
  return collapsed.slice(0, MAX_BODY_CHARS);
}

async function readTextWithLimit(
  res: Response,
  maxBytes: number
): Promise<string> {
  if (!res.body) {
    const text = await res.text();
    return text.slice(0, maxBytes);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;

      const remaining = maxBytes - totalBytes;
      if (value.byteLength <= remaining) {
        chunks.push(value);
        totalBytes += value.byteLength;
      } else {
        chunks.push(value.subarray(0, remaining));
        totalBytes += remaining;
        await reader.cancel();
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

export async function fetchAndExtractUrl(
  rawUrl: string
): Promise<ExtractedUrlContent> {
  const validated = validatePublicHttpUrl(rawUrl);

  const res = await fetch(validated.toString(), {
    method: "GET",
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      "user-agent": USER_AGENT,
      accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
    },
  });

  if (res.url) {
    validatePublicHttpUrl(res.url);
  }

  if (!res.ok) {
    throw new Error(`Failed to fetch URL (HTTP ${res.status}).`);
  }

  const finalUrl = res.url || validated.toString();
  const html = await readTextWithLimit(res, MAX_HTML_BYTES);

  const title = extractTitle(html);
  const description =
    extractMetaContent(html, "name", "description") ||
    extractMetaContent(html, "property", "og:description");
  const bodyText = extractBodyText(html);

  return {
    url: finalUrl,
    title,
    description,
    bodyText,
  };
}
