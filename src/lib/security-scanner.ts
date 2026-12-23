export interface SecurityFinding {
  type: "email" | "phone" | "internal_url" | "nda_term" | "ad_law";
  label: string;
  value: string;
}

const AD_LAW_TERMS = [
  "日本一",
  "業界No.1",
  "業界No1",
  "No.1",
  "世界初",
  "100%",
  "必ず",
  "絶対",
  "完全無料",
  "最安値",
  "最安",
  "奇跡",
  "永久保証",
] as const;

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?<!\d)(?:\+?\d{1,3}[\s-]?)?(?:0\d{1,4}[\s-]?\d{2,4}[\s-]?\d{3,4})(?!\d)/g;
const INTERNAL_URL_REGEX =
  /https?:\/\/(?:localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|[^\s/]*(?:staging|internal|admin\.|dev\.)[^\s/]*|docs\.google\.com|notion\.so)[^\s]*/gi;

export function scanCaptionForLeaks(
  text: string,
  ndaTerms: string[] = []
): SecurityFinding[] {
  if (!text) return [];

  const findings: SecurityFinding[] = [];
  const seen = new Set<string>();

  const push = (finding: SecurityFinding) => {
    const key = `${finding.type}:${finding.value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(finding);
  };

  for (const m of text.matchAll(EMAIL_REGEX)) {
    push({ type: "email", label: "Email / PII", value: m[0] });
  }

  for (const m of text.matchAll(PHONE_REGEX)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 9 && digits.length <= 13) {
      push({ type: "phone", label: "Phone / PII", value: m[0] });
    }
  }

  for (const m of text.matchAll(INTERNAL_URL_REGEX)) {
    push({
      type: "internal_url",
      label: "Internal / Staging URL",
      value: m[0],
    });
  }

  const lower = text.toLowerCase();
  for (const rawTerm of ndaTerms) {
    const term = rawTerm.trim();
    if (term.length < 3) continue;
    if (lower.includes(term.toLowerCase())) {
      push({
        type: "nda_term",
        label: "NDA / Confidential",
        value: term,
      });
    }
  }

  for (const term of AD_LAW_TERMS) {
    if (lower.includes(term.toLowerCase())) {
      push({
        type: "ad_law",
        label: "景品表示法 / Ad-Law Risk",
        value: term,
      });
    }
  }

  return findings;
}
