import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { countXWeightedChars, findNgWords } from "../src/lib/x-text.ts";
import { scanCaptionForLeaks } from "../src/lib/security-scanner.ts";
import { slugifyCampaign, buildUtmUrl } from "../src/lib/utm.ts";
import { encryptToken, decryptToken } from "../src/lib/crypto.ts";
import { getNextJstPeakSlotLocalInput } from "../src/lib/japanese-marketing.ts";
import { validatePublicHttpUrl } from "../src/lib/url-extractor.ts";
import { parseTargetDimensions } from "../src/lib/media-processor.ts";

describe("x-text", () => {
  it("counts ASCII characters as weight 1", () => {
    assert.equal(countXWeightedChars("Hello"), 5);
    assert.equal(countXWeightedChars(""), 0);
  });

  it("counts Japanese full-width characters as weight 2", () => {
    assert.equal(countXWeightedChars("あいう"), 6);
    assert.equal(countXWeightedChars("デザイン"), 8);
  });

  it("counts http(s) URLs as fixed weight 23", () => {
    assert.equal(
      countXWeightedChars("https://example.com/a/very/long/path?foo=bar&baz=qux"),
      23
    );
    assert.equal(countXWeightedChars("Check https://alt-design-office.tech"), 6 + 23);
  });

  it("counts emoji surrogate pairs as weight 2", () => {
    assert.equal(countXWeightedChars("🚀"), 2);
    assert.equal(countXWeightedChars("Hi 🚀!"), 4 + 2);
  });

  it("finds NG words case-insensitively and deduplicates matches", () => {
    const matches = findNgWords("This is 業界No.1 and cheapest! 業界no.1", [
      "業界No.1",
      "CHEAPEST",
      "missing",
      "   ",
    ]);
    assert.deepEqual(matches, ["業界No.1", "CHEAPEST"]);
    assert.deepEqual(findNgWords("Clean copy", ["ngword"]), []);
    assert.deepEqual(findNgWords("", ["ngword"]), []);
  });
});

describe("security-scanner", () => {
  it("detects email addresses", () => {
    const findings = scanCaptionForLeaks("Contact us at leak@example.com today.");
    assert.ok(findings.some((f) => f.type === "email" && f.value === "leak@example.com"));
  });

  it("detects Japanese phone numbers", () => {
    const findings = scanCaptionForLeaks("Call 03-1234-5678 for support.");
    assert.ok(findings.some((f) => f.type === "phone" && f.value === "03-1234-5678"));
  });

  it("detects internal and staging URLs", () => {
    const findings = scanCaptionForLeaks(
      "Preview at https://staging.alt-design-office.tech/draft and https://notion.so/secret"
    );
    const internalFindings = findings.filter((f) => f.type === "internal_url");
    assert.equal(internalFindings.length, 2);
  });

  it("detects NDA terms (case-insensitive, min length 3)", () => {
    const findings = scanCaptionForLeaks(
      "Working on Project Apollo with Acme Corp.",
      ["project apollo", "ab"]
    );
    assert.ok(findings.some((f) => f.type === "nda_term" && f.value === "project apollo"));
    assert.ok(!findings.some((f) => f.type === "nda_term" && f.value === "ab"));
  });

  it("detects Japanese 景品表示法 Ad-Law risk terms", () => {
    const findings = scanCaptionForLeaks("業界No.1の成果を100%保証！絶対おすすめ");
    const adLawValues = findings
      .filter((f) => f.type === "ad_law")
      .map((f) => f.value);
    assert.ok(adLawValues.includes("業界No.1"));
    assert.ok(adLawValues.includes("100%"));
    assert.ok(adLawValues.includes("絶対"));
  });

  it("returns empty array for clean text", () => {
    const findings = scanCaptionForLeaks(
      "UI/UXデザインの現場から、使いやすいフォーム設計の工夫をご紹介します。",
      ["SecretClientX"]
    );
    assert.deepEqual(findings, []);
  });
});

describe("utm", () => {
  it("slugifies campaign titles cleanly", () => {
    assert.equal(slugifyCampaign("Spring Launch 2026!"), "spring-launch-2026");
    assert.equal(slugifyCampaign("  ---Hello___World---  "), "hello-world");
    assert.equal(slugifyCampaign("日本語タイトル"), "campaign");
  });

  it("appends UTM parameters to a valid URL", () => {
    const result = buildUtmUrl("https://alt-design-office.tech/work", {
      platform: "linkedin",
      campaignTitle: "UI UX Case Study",
    });
    const parsed = new URL(result);
    assert.equal(parsed.searchParams.get("utm_source"), "linkedin");
    assert.equal(parsed.searchParams.get("utm_medium"), "social");
    assert.equal(parsed.searchParams.get("utm_campaign"), "ui-ux-case-study");
  });

  it("returns original string safely for an invalid URL", () => {
    const invalid = "not-a-valid-url";
    assert.equal(
      buildUtmUrl(invalid, { platform: "x", campaignTitle: "Test" }),
      invalid
    );
  });
});

describe("crypto", () => {
  it("round-trips encryptToken and decryptToken", () => {
    const secret = "oauth-access-token-12345-日本語";
    const encrypted = encryptToken(secret);
    assert.notEqual(encrypted, secret);
    assert.equal(encrypted.split(":").length, 3);
    assert.equal(decryptToken(encrypted), secret);
  });

  it("throws on invalid encrypted token payload", () => {
    assert.throws(() => decryptToken("invalid-payload"), {
      message: "Invalid encrypted token format",
    });
    assert.throws(() => decryptToken("a:b"), {
      message: "Invalid encrypted token format",
    });
  });
});

describe("japanese-marketing", () => {
  it("formats next JST peak slot as YYYY-MM-DDTHH:mm", () => {
    const formatted = getNextJstPeakSlotLocalInput(12, 15);
    assert.match(formatted, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});

describe("url-extractor", () => {
  it("allows public https URLs", () => {
    const parsed = validatePublicHttpUrl("https://alt-design-office.tech/news");
    assert.equal(parsed.hostname, "alt-design-office.tech");
    assert.equal(parsed.protocol, "https:");
  });

  it("blocks localhost, loopback, private IPv4, and non-http protocols", () => {
    const blockedUrls = [
      "http://localhost:3000/secret",
      "http://127.0.0.1/admin",
      "http://192.168.1.1/router",
      "http://10.0.0.1/internal",
      "file:///etc/passwd",
    ];
    for (const url of blockedUrls) {
      assert.throws(() => validatePublicHttpUrl(url), `Expected ${url} to be blocked`);
    }
  });
});

describe("media-processor", () => {
  it("resolves preset aspect ratios and valid custom WxH dimensions", () => {
    assert.deepEqual(parseTargetDimensions("4:3"), { width: 1200, height: 900 });
    assert.deepEqual(parseTargetDimensions("9:16"), { width: 1080, height: 1920 });
    assert.deepEqual(parseTargetDimensions("1000x750"), { width: 1000, height: 750 });
  });

  it("rejects invalid or out-of-range custom dimensions", () => {
    assert.equal(parseTargetDimensions("100x100"), null);
    assert.equal(parseTargetDimensions("5000x1000"), null);
    assert.equal(parseTargetDimensions("invalid"), null);
  });
});
