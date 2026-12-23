# One-Stop AI Marketing Content Hub

**`alt-design-office.tech` — Automated Multimodal Content Adaptation, Smart Media Transcoding & Multi-Platform Publishing System**

A full-stack, local-first AI content engineering platform that ingests a single raw brief plus image/video assets, performs **multimodal focal-point detection** and **platform-specific LLM copy adaptation** (`LinkedIn`, `X`, `Facebook`, `Instagram`) while preserving a unified brand voice, transcodes media to platform-exact aspect ratios with **Sharp** and **FFmpeg**, and routes approved posts through a **Dry-Run Sandbox** or **Live Official Social API Adapters**.

> **Production Live:** https://onestopsevice-content.vercel.app/
> **Built with:** Next.js 16 (App Router + Turbopack + Cache Components) · React 19 · TypeScript 5 · Tailwind CSS v4 · Anthropic Claude API (`claude-sonnet-5-6`) · Google Gemini API (`gemini-2.5-flash`) · Sharp · FFmpeg · Supabase PostgreSQL & Storage · Cloudflare R2 · GitHub Actions · AES-256-GCM

---

## Table of Contents

1. [Problem Statement & Design Goals](#1-problem-statement--design-goals)
2. [System Architecture](#2-system-architecture)
3. [AI & LLM Engineering](#3-ai--llm-engineering)
4. [Media Processing Pipeline (Images & Video/Reels)](#4-media-processing-pipeline-images--videoreels)
5. [Publishing Engine & Security Architecture](#5-publishing-engine--security-architecture)
6. [Data Model & Storage Strategy](#6-data-model--storage-strategy)
7. [API Reference](#7-api-reference)
8. [UI / UX Surface Area](#8-ui--ux-surface-area)
9. [Project Structure](#9-project-structure)
10. [Local Setup & Environment Variables](#10-local-setup--environment-variables)
11. [Known Production Hardening Roadmap](#11-known-production-hardening-roadmap)
12. [Documentation Links](#12-documentation-links)

---

## 1. Problem Statement & Design Goals

Marketing and creative teams routinely produce one core asset (a brief, single image, multi-image carousel, or short video) and must manually rewrite copy and re-crop media for four platforms with incompatible rules:

- **LinkedIn:** Professional thought-leadership tone (`です・ます` / structured hooks), up to 9 images, `4:5` / `1:1` / `1.91:1`.
- **X (Twitter):** Weighted character limit of **280 units** (full-width CJK / Japanese / emoji = **2 units**, URLs = **23 units**, ASCII = **1 unit**), max **4 images**, `16:9` single or `1:1` multi.
- **Facebook:** Warm storytelling tone, direct URL support, up to 10 images, `4:5` / `1:1` (or `9:16` Reels).
- **Instagram:** Visual-first tone, **non-clickable caption URLs** (must route CTA to bio link), uniform carousel aspect ratio, up to 10 images, `4:5` / `1:1` / `9:16` Reels.

### Core Engineering Goals
- **Local-First Developer Experience:** Zero external cloud dependencies required to boot and run end-to-end (falls back cleanly to `.local-data/*.json`, `public/uploads/`, deterministic copy adaptation, and the `/sandbox` feed).
- **Multi-Provider AI Graceful Degradation:** Automatic failover chain (`Claude` → `Gemini` → `Local Fallback`) with strict schema validation and deterministic post-processing guardrails.
- **Human-in-the-Loop Safety:** Interactive focal-point override, live copy/NG-word checks, Dry-Run Sandbox feed, per-platform failure simulation, and isolated retry without blocking sibling platforms.
- **Bilingual Operator UI:** Instant `日本語` / `EN` switching powered by React 19 `useSyncExternalStore` (zero hydration mismatch).

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph Client["Next.js 16 Client UI (React 19, Tailwind v4, i18n JA/EN)"]
        UI1["/ — Dashboard, Analytics, AI Planner & Report"]
        UI2["/campaigns/new — Brief, URL Import, Templates & 4E"]
        UI3["/campaigns/[id] — Review Studio, Tone Check, 3 Hooks & Diff"]
        UI4["/brand-voice — Brand Guidelines & Live Copy Tester"]
        UI5["/knowledge — Knowledge Base & NDA Classification"]
        UI6["/sandbox — Dry-Run 4-Platform Social Feed"]
        UI7["/settings/connections — OAuth, Token Vault & Audit Logs"]
        UI8["/login — Internal Team Auth Gate (proxy.ts)"]
    end

    subgraph API["Next.js Route Handlers (Server-Side)"]
        R1["POST /api/campaigns & /from-url & /weekly-plan"]
        R2["POST /api/campaigns/[id]/posts/[platform]/{regenerate,hooks,tone-check}"]
        R3["PATCH /api/campaigns/[id]/variants/[variantId]"]
        R4["POST /api/campaigns/[id]/posts/[platform]/publish & /publish-all"]
        R5["GET/POST /api/analytics/{sync,weekly-report}"]
        R6["GET/POST /api/scheduler/run (GitHub Actions 15m Cron)"]
        R7["GET/PUT/DELETE /api/connections & /api/oauth/[platform]/*"]
        R8["GET/POST/PATCH/DELETE /api/knowledge & /api/audit-logs"]
        R9["POST /api/intake/draft & GET /api/intake/openapi.json"]
    end

    subgraph AI["AI & Guardrail Pipeline"]
        ROUTER["Provider Router<br/>Claude → Gemini → Local Fallback"]
        CL["Anthropic Messages API<br/>claude-sonnet-5-6 (Copy + Vision)"]
        GM["Google GenAI SDK<br/>gemini-2.5-flash (Copy + Vision)"]
        GUARD["Post-Processing Guardrails<br/>Markdown Cleaner · NG Words · X 280-Weight · Lang Detect"]
    end

    subgraph Media["Media Transcoding Pipeline"]
        IMG["Sharp (mozjpeg)<br/>smart_crop / blur_pad / solid_pad"]
        VID["FFmpeg Static (H.264 + AAC)<br/>smart_crop / blur_pad / solid_pad"]
    end

    subgraph Storage["Unified Storage & Persistence"]
        ST["src/lib/storage.ts<br/>R2 → Supabase Storage (1GB Free) → Local"]
        DB["Supabase PostgreSQL (Migrations 0001–0005)<br/>+ Local JSON Fallback (.local-data/)"]
        VAULT["AES-256-GCM Token Vault<br/>(src/lib/crypto.ts) + OAuth Auto-Refresh"]
    end

    subgraph Pub["Publishing Engine (Adapter Pattern)"]
        RT["Smart Per-Platform Router"]
        DRY["MockDryRunAdapter → /sandbox"]
        LI["LinkedInLiveAdapter"]
        XX["XLiveAdapter (API v2)"]
        FB["FacebookLiveAdapter (/photos & /feed)"]
        IG["InstagramLiveAdapter (2-Step Container)"]
    end

    UI2 --> R1
    UI3 --> R2 & R3 & R4 & R5
    UI6 --> R6 & R7
    R1 & R2 --> ROUTER
    ROUTER --> CL & GM
    CL & GM --> GUARD
    R1 & R3 --> IMG & VID
    IMG & VID --> ST
    R1 & R2 & R3 & R4 --> DB
    R7 --> VAULT
    R4 & R5 & R6 --> RT
    VAULT --> RT
    RT --> DRY & LI & XX & FB & IG
```

---

## 3. AI & LLM Engineering

### 3.1 Multi-Provider Priority & Failover
Implemented in [`src/lib/ai/gemini.ts`](src/lib/ai/gemini.ts) and [`src/lib/ai/claude.ts`](src/lib/ai/claude.ts):

| Priority | Provider | Default Model | Capabilities | Activation |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Anthropic Claude** | `claude-sonnet-5-6` *(override via `ANTHROPIC_MODEL`)* | Copywriting (JSON) + Vision Focal Point | `ANTHROPIC_API_KEY` set |
| **2** | **Google Gemini** | `gemini-2.5-flash` | Structured `responseSchema` Copy + Vision Focal Point | `GEMINI_API_KEY` set |
| **3** | **Local Fallback** | Deterministic TS Pipeline | Language-aware summary + bullet formatting | No API keys set (or API failure) |

### 3.2 Engineering Notes for Claude Sonnet 5.6
- **Direct REST Integration:** Calls `https://api.anthropic.com/v1/messages` (`anthropic-version: 2023-06-01`) via native `fetch` with zero extra SDK overhead.
- **No Deprecated `temperature`:** Omits `temperature` (deprecated on `claude-sonnet-5-6`, which returns `400 invalid_request_error` if provided).
- **Adaptive Thinking Budget Control:** Sets `output_config: { effort: "low" }` and `max_tokens: 8192` (copy) / `1024` (vision) so adaptive thinking blocks (`content: [{ type: "thinking" }, { type: "text" }]`) never truncate multilingual (especially Thai/Japanese) JSON payloads.
- **Dynamic Schema Pruning:** `generatePlatformCopiesWithClaude({ prompt, platforms })` requests **only** the target platform keys (e.g., `{"facebook": ...}` on single-platform regenerate), cutting latency and token cost by ~75%.
- **Safe Content Block Extraction:** Selects `json.content?.find((c) => c.type === "text")?.text`, strips optional Markdown code fences, and extracts the outermost JSON object before parsing.

### 3.3 Prompt & Post-Processing Guardrails
Every LLM response and fallback output passes through deterministic safety checks:
- **Language Auto-Detection (`detectBriefLanguage`):** Counts Thai (`U+0E00–U+0E7F`) vs Japanese Kana (`U+3040–U+30FF`) code points to resolve `auto` → `th | ja | en` without accidentally greeting Thai briefs with Japanese `こんにちは`. Operators can also explicitly override **Output Post Language** (`auto | ja | th | en`).
- **Boilerplate Suppression:** System/user prompts instruct the model to discard chat-assistant preamble (e.g., `"Here are some suggested titles:"`, `"เลือกให้ตามอารมณ์ที่ต้องการใช้ครับ"`) and distill only publication-ready content.
- **Markdown Sanitizer (`cleanMarkdownForSocial`):** Strips raw `###`, `**`, `__`, `*`, `---`, and backticks while preserving `\n\n` paragraph breaks and converting list items into clean `• ` bullets.
- **Newline-Preserving NG Word Stripper (`stripNgWords`):** Only collapses horizontal whitespace (`/[ \t]{2,}/g`), preventing accidental wall-of-text flattening.
- **X Weighted Character Counter (`src/lib/x-text.ts`):**
  - `http(s)://\S+` → fixed **23 units**
  - ASCII / Latin-1 / half-width → **1 unit**
  - CJK / Japanese / full-width punctuation / emoji (iterated by Unicode code point so surrogate pairs count once) → **2 units**
  - Hard ceiling: **280 units** (~140 full-width JP characters).

### 3.4 Multimodal Vision Focal-Point Detection
On image upload, the active vision provider receives the base64 image and returns normalized coordinates:
```json
{ "focalX": 0.50, "focalY": 0.42, "descriptionJp": "..." }
```
Values are clamped to `[0, 1]` and stored per `media_asset`. Operators can click directly on the original image in **Review Studio** to override `(focalX, focalY)` and trigger instant server-side re-cropping via Sharp.

### 3.5 AI Workload-Reduction & Japanese SNS Optimization Suite
- **Content Pillar Templates (`src/lib/campaign-templates.ts`):** `Case Study`, `UI/UX Tips`, `Team Culture`, and `Announcement` presets auto-fill distinct per-platform angles, goal, fit mode, and brief outlines while keeping a unified brand Mood & Tone.
- **Per-Platform Context / Angle Overrides & 4E Mood Selector (`src/lib/japanese-marketing.ts`):** Optional `Educate / Entertain / Empower / Engage` intent pills and platform-specific angles keep all 4 channels non-repetitive.
- **1-Click 3-Hook A/B Generator (`/api/campaigns/[id]/posts/[platform]/hooks`) & Fold-Line Indicator:** Generates 3 opening hooks (*Question / Metric / Sharp Insight*) and flags opening text exceeding `さらに表示` / `続きを読む` limits (`LI 140 / IG 125 / FB 180`).
- **1-Click Japanese Naturalness & Tone Check (`/api/campaigns/[id]/posts/[platform]/tone-check`):** On-demand editor review checking natural phrasing (`翻訳調`), `敬語` consistency, NG words, and platform formatting with a 0–100 score and `Apply Suggested Fix`.
- **Brand Learning Loop (`/api/brand-guidelines/examples`):** Promote high-performing or human-edited posts directly into `Brand Voice` Few-Shot examples (latest 3 injected into prompts).
- **URL-to-Campaign (`src/lib/url-extractor.ts`, `/api/campaigns/from-url`):** SSRF-safe URL ingestion (blocks localhost, loopback, private IPv4, non-http/https, 8s timeout, 1MB cap) auto-drafts campaign briefs.
- **AI Weekly Content Planner (`/api/campaigns/weekly-plan`):** Plans a balanced weekly 4E lineup from `Approved-for-Media` knowledge with 1-click deep links to `/campaigns/new`.
- **AI Weekly Executive Report (`/api/analytics/weekly-report`):** Summarizes `campaigns`, `publish_logs`, and `post_metrics` into highlights, recommendations, and Copy/Download Markdown.
- **Auto UTM Builder (`src/lib/utm.ts`):** Automatically appends `utm_source` (`linkedin | x | facebook`), `utm_medium=social`, and `utm_campaign` to clickable URLs for GA4 attribution.

---

## 4. Media Processing Pipeline (Images & Video/Reels)

### 4.1 Image Pipeline — [`src/lib/media-processor.ts`](src/lib/media-processor.ts) (`sharp`)
EXIF orientation is normalized first via `.rotate()`, then encoded to JPEG (`quality: 88, mozjpeg: true`):

| Fit Mode | Algorithm | Output Behavior |
| :--- | :--- | :--- |
| `smart_crop` | Computes largest crop box matching target aspect ratio inside `(srcW, srcH)`, centers on `(focalX * srcW, focalY * srcH)`, clamps to bounds, extracts & resizes | Exact frame fill with subject preserved |
| `blur_pad` | Background: `fit: "cover"` → `.blur(28)` → `.modulate({ brightness: 0.78 })`. Foreground: `fit: "inside"` composited centered | Full original image intact, aesthetic ambient edges |
| `solid_pad` | Solid brand-color canvas (from Brand Voice `brandColors.background`) + foreground scaled to 92% safe inset centered | Clean studio framing for UI/portfolio shots |

**Image Target Dimensions:** `4:5` (`1080×1350`) · `1:1` (`1080×1080`) · `16:9` (`1200×675`) · `1.91:1` (`1200×627`).

### 4.2 Video / Reels Pipeline — [`src/lib/video-processor.ts`](src/lib/video-processor.ts) (`ffmpeg-static`)
Configured with `serverExternalPackages: ["ffmpeg-static", "sharp"]` in [`next.config.ts`](next.config.ts) so Turbopack leaves native binaries external.

- Accepts `MP4 / MOV / WebM` up to **50 MB** (single video per campaign, up to **60s** output cap).
- Encodes to web-ready **H.264 (`libx264`, `-preset veryfast`, `-crf 26`, `-pix_fmt yuv420p`) + AAC (`128k`) + `-movflags +faststart`**.
- Supports all three fit modes via FFmpeg filter graphs:
  - `smart_crop`: `scale=...:increase,crop=W:H:'min(max(0,iw*FX-W/2),iw-W)':'min(max(0,ih*FY-H/2),ih-H)'`
  - `blur_pad`: `filter_complex` with `boxblur=20:5`, `eq=brightness=-0.12`, and centered `overlay` (preserving optional audio stream `0:a?`)
  - `solid_pad`: `scale` (92% safe inset, even dimensions) + `pad` with `0xRRGGBB` brand hex color.
- Cleans up temporary OS directories in `finally` blocks and falls back gracefully if transcoding fails.

### 4.3 Platform Media Matrix

| Platform | Image Default | Image Alternates | Video Default | Video Alternates | Max Images |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **LinkedIn** | `4:5` (`1080×1350`) | `1:1`, `1.91:1` | `1:1` (`720×720`) | `16:9`, `9:16` | 9 |
| **X (Twitter)** | `16:9` (`1200×675`) | `1:1` *(auto for multi)* | `16:9` (`1280×720`) | `1:1`, `9:16` | **4** |
| **Facebook** | `4:5` (`1080×1350`) | `1:1` | `9:16` (`720×1280`) | `1:1`, `16:9` | 10 |
| **Instagram** | `4:5` (`1080×1350`) | `1:1` | `9:16` (`720×1280`) | `1:1`, `4:5` | 10 |

---

## 5. Publishing Engine & Security Architecture

### 5.1 Adapter Pattern — [`src/lib/publishers/`](src/lib/publishers)
All publishers conform to `SocialPublisherAdapter.publish(payload: PublishPayload): Promise<PublishResult>`:

- **`MockDryRunAdapter`:** Validates X weighted char limits & max image counts, supports `simulateFailure: true` (returns simulated HTTP 503 for retry testing), and publishes to `/sandbox?platform=...&postId=...`.
- **`LinkedInLiveAdapter`:** `POST https://api.linkedin.com/rest/posts` (supports single `content.media` and 2–9 image `content.multiImage`, both `urn:li:person:...` and `urn:li:organization:...`).
- **`XLiveAdapter`:** `POST https://api.twitter.com/2/tweets` with v2 media upload (up to 4 images, graceful text fallback).
- **`FacebookLiveAdapter`:** Single photo via `/{pageId}/photos`, 2–10 photos via `published=false` + `attached_media` on `/{pageId}/feed`, plus canonical `permalink_url` lookup.
- **`InstagramLiveAdapter`:** Single, Carousel, and Reels publishing with `waitForIgContainer` status polling (uses Public HTTPS URLs from Supabase Storage or Cloudflare R2).

### 5.2 Smart Per-Platform Routing
Implemented in [`src/lib/publishers/index.ts`](src/lib/publishers/index.ts):
- Platforms with a real registered token (`status === "connected"`, `accountType !== "sandbox"`, encrypted token present) automatically surface a **`Publish Live → <Account Name>`** action alongside an explicit **`Dry-Run (Sandbox)`** button.
- Unconnected or Sandbox platforms remain safely isolated in **Dry-Run** mode.
- Failures are isolated per platform (`partial_failed` campaign status) with one-click **`Retry Publish`** and immutable audit entries in `.local-data/publish-logs.json`.

### 5.3 Encryption, Auth Guard, OAuth Auto-Refresh & Confidentiality Guardrails
- **Encryption at Rest (`src/lib/crypto.ts`):** OAuth / Page Access Tokens (including `refresh_token_enc`) are encrypted with **AES-256-GCM** (`ivHex:tagHex:cipherHex`). Raw tokens and ciphertext are **never** returned to client API responses.
- **Internal Auth Guard (`src/proxy.ts` + `/login`):** Next.js 16 proxy protects pages and APIs via Supabase Auth cookies (exempts `/login`, `/api/scheduler/run`, `/api/intake/draft`, and `/api/intake/openapi.json` which use dedicated Bearer secrets).
- **1-Click OAuth 2.0 & Auto-Refresh (`src/app/api/oauth/[platform]/*`, `src/lib/oauth-refresh.ts`):** Supports Meta FB/IG, LinkedIn, and X (PKCE). Refreshes expiring X/LinkedIn tokens automatically in the 15-minute scheduler and proactively before Live Publish (≤ 5 min remaining), plus manual `Refresh Token` UI and Expiry Health badges.
- **Knowledge Safety & Pre-Publish Leak Scanner (`src/lib/knowledge-store.ts`, `src/lib/security-scanner.ts`):** Only `approved_for_media` items are ever injected into AI prompts. Deterministic 0-token scanning flags emails, phone numbers, internal/staging URLs, NDA terms (hard-blocks Approve/Publish), and Japanese 景品表示法 (Ad-Law) risk terms.
- **Executive ChatGPT Intake API (`/api/intake/draft` + `/api/intake/openapi.json`):** Fail-closed `INTAKE_API_KEY` Bearer auth (`timingSafeEqual`), HTTP `422` rejection on NDA/internal-URL hits, forced `status: "in_review"` (never auto-publishes), plus **Team Audit Log** (`src/lib/audit-store.ts`) and optional **Discord/Slack Webhook Notifier** (`src/lib/notifier.ts`).
- **GitHub Actions 15-Minute Auto-Scheduler (`.github/workflows/scheduled-publish.yml`):** Polls `GET /api/scheduler/run` every 15 minutes (free tier compatible, bypassing Vercel Hobby's daily cron limit).

---

## 6. Data Model & Storage Strategy

| Layer | Local Development (Zero-Config) | Cloud Production Target |
| :--- | :--- | :--- |
| **Database** | `.local-data/campaigns.json`, `connections.json`, `publish-logs.json` | Supabase PostgreSQL ([`0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql)) with RLS |
| **Object Storage** | `public/uploads/` (gitignored) | Cloudflare R2 (S3-compatible via `@aws-sdk/client-s3`) |
| **Auth** | Internal dev mode | Supabase Auth (equal-permission team RLS policies ready) |

### Relational Schema (`supabase/migrations/0001`–`0005`)
1. `0001_initial_schema.sql` — `brand_guidelines`, `social_connections`, `campaigns`, `media_assets`, `platform_posts`, `platform_media_variants`, `publish_logs`, RLS policies, and public `media` Storage bucket (1GB free).
2. `0002_post_metrics.sql` — `post_metrics` table for Live Engagement Analytics Sync.
3. `0003_angles_and_review_workflow.sql` — `platform_angles`, `review_notes`, and `approved_by` columns.
4. `0004_knowledge_base.sql` — `knowledge_items` table with `classification` (`approved_for_media | internal | nda_confidential`).
5. `0005_audit_logs.sql` — `audit_logs` table for team governance & change history.

---

## 7. API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` / `PUT` | `/api/brand-guidelines` | Read or validate (Zod) & update Brand Voice guidelines (logged to Audit Log) |
| `POST` | `/api/brand-guidelines/examples` | Append a caption into `Brand Voice` Few-Shot examples (Learning Loop) |
| `GET` / `POST` | `/api/knowledge` | List or create Knowledge Base / NDA items (`approved_for_media | internal | nda_confidential`) |
| `PATCH` / `DELETE` | `/api/knowledge/[id]` | Update classification/content or delete Knowledge Base item |
| `GET` | `/api/campaigns` | List all campaigns with resolved media URLs |
| `POST` | `/api/campaigns` | Multipart upload (images 1–10 or video 1 ≤ 50MB) → Vision → AI copy (`tone4E`, `platformAngles`, `enableUtm`, approved knowledge) → Sharp/FFmpeg |
| `POST` | `/api/campaigns/from-url` | SSRF-safe URL extraction → AI campaign brief draft |
| `POST` | `/api/campaigns/weekly-plan` | Generate balanced weekly 4E campaign plan from approved knowledge |
| `GET` / `PATCH` / `DELETE` | `/api/campaigns/[id]` | Fetch, edit brief/angles (optionally regenerate all), or delete campaign |
| `POST` | `/api/campaigns/[id]/duplicate` | Clone an existing campaign into a fresh draft |
| `PATCH` | `/api/campaigns/[id]/posts/[platform]` | Save edited caption, hashtags, review notes, approval (`approvedBy`), or schedule |
| `POST` | `/api/campaigns/[id]/posts/[platform]/regenerate` | Regenerate single platform copy with optional custom instruction |
| `POST` | `/api/campaigns/[id]/posts/[platform]/hooks` | Generate 3 opening hook variants (`Question / Metric / Sharp Insight`) |
| `POST` | `/api/campaigns/[id]/posts/[platform]/tone-check` | On-demand Japanese naturalness, keigo, NG word, and platform quality check |
| `POST` | `/api/campaigns/[id]/posts/[platform]/publish` | Publish single platform (`mode: "live" | "dry_run"`, optional `simulateFailure`) |
| `POST` | `/api/campaigns/[id]/publish-all` | Publish all enabled unpublished platforms for a campaign |
| `PATCH` | `/api/campaigns/[id]/variants/[variantId]` | Toggle selection or re-render media variant (`fitMode`, `aspectRatio`, `focalX`, `focalY`) |
| `GET` / `POST` | `/api/analytics/sync` | Read synced metrics or pull live engagement stats from FB/IG/X/LinkedIn |
| `POST` | `/api/analytics/weekly-report` | Generate executive weekly summary & downloadable Markdown report |
| `GET` | `/api/connections` | Return safe connection statuses, `oauthConfigured`, publish mode, and publish logs |
| `PUT` / `DELETE` | `/api/connections/[platform]` | Encrypt & save (`personal_test | company | sandbox`) or disconnect platform |
| `POST` | `/api/connections/[platform]/refresh` | Manually refresh stored X / LinkedIn OAuth token |
| `GET` | `/api/oauth/[platform]/start` & `/callback` | 1-Click OAuth 2.0 redirect & token exchange (Meta, LinkedIn, X PKCE) |
| `GET` | `/api/audit-logs` | Read recent Team Audit Log entries |
| `POST` | `/api/intake/draft` | External ChatGPT Custom GPT Actions endpoint (`INTAKE_API_KEY`, NDA guardrail, forced `in_review`) |
| `GET` | `/api/intake/openapi.json` | OpenAPI 3.1.0 schema for ChatGPT Custom GPT Actions import |
| `GET` / `POST` | `/api/scheduler/run` | Refresh expiring tokens & execute due `scheduled` posts (GitHub Actions 15-min cron) |

---

## 8. UI / UX Surface Area

- **`/` Dashboard:** Pipeline counts (`Draft`, `In Review`, `Scheduled`, `Published`), live **Publishing Performance Analytics** (success rate, per-platform bar chart, Dry-Run vs Live), **List / Monthly Calendar View** toggle with platform filters, platform spec summary, and live environment status checklist.
- **`/campaigns/new` New Campaign:** Japanese/English sample brief autofill, **Output Post Language** selector (`Auto-detect | 日本語 | ภาษาไทย | English`), drag-and-drop multi-image/video upload with reordering, **official brand-colored platform toggles** (LinkedIn `#0A66C2`, X `#000000`, Facebook `#1877F2`, Instagram gradient), and default Fit Mode selector.
- **`/campaigns/[id]` Review Studio:** Switch between **`Edit Mode`** and **`4-SNS Preview`** (2×2 side-by-side live mockups). Includes authentic LinkedIn `さらに表示` clamp, X 1/2/3/4 media grid + weighted char bar, Facebook collage, Instagram carousel + raw-URL warning, interactive **Focal Point Picker** (click image / video anchor presets), per-platform AI Regenerate, `Publish Live → <Account>` / `Dry-Run` / `Simulate Error` / `Retry Publish`, and `Publish All 4 (Sandbox)`.
- **`/brand-voice` Brand Voice Manager:** Manage brand identity, colors for solid padding, NG words, per-platform politeness/hashtag/CTA/few-shot rules, and **Live Copy Tester**.
- **`/sandbox` Sandbox Feed:** Real preview feed displaying all Dry-Run published posts across all 4 platforms with platform filter tabs.
- **`/settings/connections` Connections & Publishing:** Built-in bilingual step-by-step **key acquisition guides** with Developer Portal links and required scopes, 1-click Sandbox connect, AES-256-GCM encrypted token form (`autoComplete` hardened), manual Scheduler runner, and clickable Publish Logs.

---

## 9. Project Structure

```text
src/
├── app/
│   ├── page.tsx                                        # Dashboard, Analytics & Calendar
│   ├── brand-voice/page.tsx                            # Brand Voice Manager
│   ├── campaigns/new/page.tsx                          # Campaign creation form
│   ├── campaigns/[id]/page.tsx                         # Review & Approval Studio
│   ├── sandbox/page.tsx                                # Dry-Run Sandbox Feed
│   ├── settings/connections/page.tsx                   # Connections, Guides & Logs
│   └── api/                                            # REST route handlers (13 endpoints)
├── components/
│   ├── i18n/language-provider.tsx                      # JA/EN store (useSyncExternalStore)
│   ├── layout/app-shell.tsx                            # Sidebar, language switch & env badges
│   ├── brand-voice/brand-voice-editor.tsx              # Guidelines editor & Live Copy Tester
│   ├── campaigns/
│   │   ├── new-campaign-form.tsx
│   │   ├── review-studio.tsx
│   │   └── social-feed-mockup.tsx                      # Authentic LI / X / FB / IG cards
│   ├── dashboard/
│   │   ├── analytics-summary.tsx
│   │   ├── campaigns-view.tsx
│   │   └── content-calendar.tsx
│   ├── sandbox/sandbox-feed.tsx
│   └── settings/connections-manager.tsx
├── lib/
│   ├── ai/
│   │   ├── claude.ts                                   # Anthropic Messages API (Copy + Vision)
│   │   └── gemini.ts                                   # Provider router, Gemini SDK & guardrails
│   ├── publishers/
│   │   ├── types.ts
│   │   ├── dry-run-adapter.ts
│   │   ├── live-adapters.ts                            # LI / X / FB (/photos) / IG (2-step)
│   │   └── index.ts                                    # Smart routing & scheduler runner
│   ├── supabase/{client,server}.ts
│   ├── brand-defaults.ts
│   ├── campaign-store.ts
│   ├── crypto.ts                                       # AES-256-GCM token vault
│   ├── media-processor.ts                              # Sharp image pipeline
│   ├── publish-store.ts
│   ├── r2.ts                                           # Cloudflare R2 S3 presigner
│   ├── storage.ts                                      # Unified R2 / local upload adapter
│   ├── video-processor.ts                              # FFmpeg static video pipeline
│   └── x-text.ts                                       # X weighted char counter & NG words
└── types/domain.ts                                     # Zod schemas & PLATFORM_SPECS
supabase/migrations/0001_initial_schema.sql             # Production PostgreSQL schema + RLS
docs/
├── MASTER_PLAN.md
└── PROGRESS_CHECKLIST.md
```

---

## 10. Local Setup & Environment Variables

### Prerequisites
- **Node.js** `>= 20` (developed on `v26.13.1`)
- **npm** `>= 10`

### Quick Start
```bash
git clone https://github.com/xhier2547/OneStopSevice-Content.git
cd OneStopSevice-Content
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:3000`. The app boots immediately in **Local-First mode** even before any API keys are configured.

### Environment Variables (`.env` / `.env.local`)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `ANTHROPIC_API_KEY` | Optional* | Preferred LLM & Vision provider (`claude-sonnet-5-6`) |
| `ANTHROPIC_MODEL` | Optional | Override default Claude model (e.g. `claude-haiku-5-5`) |
| `GEMINI_API_KEY` | Optional* | Fallback LLM & Vision provider (`gemini-2.5-flash`) |
| `TOKEN_ENCRYPTION_KEY` | Recommended | 64-char hex key for AES-256-GCM token encryption |
| `APP_PUBLISH_MODE` | Optional | `dry_run` (default) or `live` |
| `NEXT_PUBLIC_SUPABASE_URL` | Production | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | Supabase service role key |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_NAME` / `R2_PUBLIC_BASE_URL` | Optional | Cloudflare R2 storage (optional upgrade beyond Supabase Storage 1GB free tier) |
| `META_APP_ID` / `META_APP_SECRET` | Optional | Enable 1-Click OAuth 2.0 for Facebook & Instagram |
| `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` | Optional | Enable 1-Click OAuth 2.0 + Auto-Refresh for LinkedIn |
| `X_CLIENT_ID` / `X_CLIENT_SECRET` | Optional | Enable 1-Click OAuth 2.0 (PKCE) + Auto-Refresh for X |
| `CRON_SECRET` | Optional | Bearer secret protecting `GET /api/scheduler/run` |
| `INTAKE_API_KEY` | Optional | Bearer secret enabling `POST /api/intake/draft` (ChatGPT Custom GPT Actions) |
| `NOTIFY_WEBHOOK_URL` | Optional | Discord or Slack webhook URL for intake / publish / failure alerts |
| `NEXT_PUBLIC_DISABLE_SIGNUP` | Optional | Set `true` after creating team accounts to hide Sign Up tab |

*\*If neither `ANTHROPIC_API_KEY` nor `GEMINI_API_KEY` is set, the system gracefully falls back to the local deterministic copy adapter.*

### Verification Commands
```bash
npm test         # Node native unit test suite (tests/core-logic.test.ts — 19/19 tests)
npm run lint     # ESLint (0 errors)
npx tsc --noEmit # TypeScript strict check (0 errors)
npm run build    # Next.js 16 Turbopack production build (24/24 pages)
```

---

## 11. Future Roadmap (Phases 6–7)

See [`docs/PROGRESS_CHECKLIST.md`](docs/PROGRESS_CHECKLIST.md) for the complete phase-by-phase breakdown (`[x]` done vs `[ ]` planned):
- **Phase 6 (Creative & Knowledge Automation):** Vector Auto-RAG over larger knowledge bases, Auto Brand Frame / Carousel Cover composition (Sharp / Canva / Figma), and Dedicated FFmpeg / AI Video Generation Orchestrator (Cloud Run / VPS worker + Veo / Kling / Runway).
- **Phase 7 (Executive Autonomous Intake):** Connect live ChatGPT Custom GPT Actions (`INTAKE_API_KEY`) + grounded web research with source citations, keeping the mandatory Human Approval Gate & NDA leak scanner active.
- **Operations:** Configure `NOTIFY_WEBHOOK_URL` for live Discord/Slack alerts, complete Meta App Review for public Live posts, and set `NEXT_PUBLIC_DISABLE_SIGNUP=true`.

---

## 12. Documentation Links

- [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md) — Approved product architecture, Japanese tone matrix, and 5-phase roadmap.
- [`docs/PROGRESS_CHECKLIST.md`](docs/PROGRESS_CHECKLIST.md) — Complete completed (`[x]`) vs planned (`[ ]`) checklist across Phases 1–7.
- [`supabase/migrations/`](supabase/migrations) — PostgreSQL DDL migrations (`0001`–`0005`), RLS policies, and public `media` Storage bucket.
