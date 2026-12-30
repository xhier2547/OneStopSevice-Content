# Progress Checklist — `alt-design-office.tech` AI Marketing Content Hub

อัปเดตล่าสุด: **2026-12-30** (Production Live บน Vercel + Supabase PostgreSQL/Storage)

- Production URL: `https://onestopsevice-content.vercel.app/`
- GitHub Repo: `https://github.com/xhier2547/OneStopSevice-Content.git`

สัญลักษณ์:
- `[x]` ทำเสร็จแล้วและผ่าน `npm run lint` + `npx tsc --noEmit`
- `[ ]` ยังไม่ได้ทำ / รอต่อบริการจริงหรือพัฒนาในรอบถัดไป

---

## Phase 1: Project Foundation, Cloud Database & Internal Auth

### ทำเสร็จแล้ว `[x]`
- [x] Setup Next.js 16 (App Router, TypeScript, Tailwind CSS v4, ESLint, `cacheComponents: true`)
- [x] บันทึก Master Plan ใน [MASTER_PLAN.md](MASTER_PLAN.md) และคู่มือวิศวกรรมใน [README.md](../README.md)
- [x] สร้าง Domain Types & Platform Media Specs (`PLATFORM_SPECS`) ใน `src/types/domain.ts`
- [x] สร้างตัวนับตัวอักษรญี่ปุ่นสำหรับ X (`countXWeightedChars`: ญี่ปุ่น/Emoji=2, URL=23) และตัวตรวจ NG Words (`findNgWords`) ใน `src/lib/x-text.ts`
- [x] สร้าง App Shell + Sidebar + Global JA/EN Language Switcher (`src/components/i18n/language-provider.tsx`)
- [x] สร้างหน้า Brand Voice & Guidelines Manager (`/brand-voice`) + Shared Brand Store (`src/lib/brand-store.ts`) + Live Japanese Copy Tester
- [x] ออกแบบและรัน SQL Schema ใน Supabase:
  - [0001_initial_schema.sql](../supabase/migrations/0001_initial_schema.sql) (7 ตาราง + RLS + Public `media` bucket 1GB ฟรี)
  - [0002_post_metrics.sql](../supabase/migrations/0002_post_metrics.sql) (ตาราง `post_metrics` สำหรับ Live Engagement Sync)
  - [0003_angles_and_review_workflow.sql](../supabase/migrations/0003_angles_and_review_workflow.sql) (คอลัมน์ `platform_angles`, `review_notes`, `approved_by`)
- [x] เชื่อม `campaign-store.ts`, `publish-store.ts`, `brand-store.ts`, `analytics-store.ts` กับ Supabase PostgreSQL (พร้อม Local JSON fallback)
- [x] สร้างหน้า **Login** (`/login`) รองรับ username (`admin`) หรือ email และ **Auth Guard** ด้วย Next.js 16 `src/proxy.ts`
- [x] Deploy ขึ้น **Vercel Production** สำเร็จ พร้อมตั้งค่า `TOKEN_ENCRYPTION_KEY`

### ทำเสร็จแล้ว `[x]`
- [x] รัน `0002_post_metrics.sql` และ `0003_angles_and_review_workflow.sql` ใน Supabase SQL Editor เรียบร้อยแล้ว
- [x] ตั้งค่า `TOKEN_ENCRYPTION_KEY` บน Vercel

### ยังไม่ได้ทำ `[ ]`
- [ ] ตั้ง `NEXT_PUBLIC_DISABLE_SIGNUP=true` ใน Vercel หลังสร้างบัญชีทีมครบแล้ว

---

## Phase 2: AI Copywriting, Smart Media & Brand Learning Loop

### ทำเสร็จแล้ว `[x]`
- [x] ติดตั้ง `@google/genai`, `sharp`, และต่อ **Anthropic Claude API (`claude-sonnet-5-6`)** เป็น AI หลัก (`src/lib/ai/claude.ts`) + Gemini `gemini-2.5-flash` fallback (`src/lib/ai/gemini.ts`)
- [x] สร้าง 3-Tier Unified Storage (`R2 → Supabase Storage 1GB ฟรี → Local`) ใน `src/lib/storage.ts`
- [x] สร้าง Sharp Smart Media Processor (`src/lib/media-processor.ts`): `smart_crop` (ตาม `focalX, focalY`), `blur_pad`, `solid_pad` (สีแบรนด์)
- [x] รองรับ Output Language (`auto | ja | th | en`), Markdown cleaner (`cleanMarkdownForSocial`), และ newline-preserving `stripNgWords`
- [x] **Per-Platform Context / Angle Override**: กำหนดมุมเล่าเรื่องเฉพาะแพลตฟอร์มรายแคมเปญได้ในหน้า `New Campaign` และแท็บ `Brief & Source` ของ `Review Studio` (ยังคง Mood & Tone กลางเดียวกัน)
- [x] **Brand Learning Loop**: ปุ่ม `Save as Brand Example` (`Review Studio`) และ `Learn Style` (`Dashboard`) เพิ่มโพสต์จริงเข้า `examplePosts` ของ `Brand Voice` และฉีด Few-Shot Examples เข้า prompt ของ Claude/Gemini อัตโนมัติ
- [x] **Campaign Templates / Content Pillars** (`src/lib/campaign-templates.ts`): แม่แบบ `制作実績 (Case Study)`, `UI/UX Tips`, `Team Culture`, `Announcement` เติม Angle 4 แพลตฟอร์ม, เป้าหมาย, Fit Mode และโครงบรีฟอัตโนมัติใน `New Campaign` และ `Brief & Source` tab
- [x] **1-Click Japanese Naturalness & Tone Check** (`/api/campaigns/[id]/posts/[platform]/tone-check`): กดตรวจคุณภาพภาษาญี่ปุ่น/ระดับ `敬語`/NG Words/ความเหมาะกับแพลตฟอร์มเฉพาะตอนที่ต้องการ พร้อมคะแนนและปุ่ม `Apply Suggested Fix`
- [x] **Tone 4E Mood / Intent Selector** (`Educate / Entertain / Empower / Engage`): เลือกโทนอารมณ์/เจตนาหลักของโพสต์เพื่อปรับน้ำเสียงให้เหมาะกับเป้าหมายแคมเปญ
- [x] **1-Click 3-Hook A/B Generator + `さらに表示` Fold-Line Indicator** (`/api/campaigns/[id]/posts/[platform]/hooks`): สร้างตัวเลือกเปิดเรื่อง 3 สไตล์ในคลิกเดียว พร้อมแถบตรวจความยาวบรรทัดเปิดก่อนถูกตัด `さらに表示 / 続きを読む` (LinkedIn / Instagram / Facebook)
- [x] **Japan Peak Time Presets (`08:00 / 12:15 / 19:30 JST`) + JP Hashtag Mix Hint**: ปุ่มลัดตั้งเวลาโพสต์ช่วง Peak ของผู้ใช้ญี่ปุ่น (JST) และคำแนะนำสัดส่วนแฮชแท็ก (`Big 1–2 / Mid 2–3 / Brand 1`)
- [x] **Japanese 景品表示法 (Ad-Law) Compliance Scanner** (0 AI Tokens): ตรวจจับคำโฆษณาเกินจริง/ต้องห้ามตามกฎหมายญี่ปุ่น (เช่น `絶対`, `必ず`, `100%`, `No.1`) ใน `src/lib/security-scanner.ts` และแจ้งเตือนใน `Review Studio` (ไม่บล็อกการ Approve)
- [x] **Auto UTM Tracking Builder (GA4)** (`src/lib/utm.ts`, `New Campaign` toggle + per-platform UTM URLs for LI/X/FB)

### ยังไม่ได้ทำ `[ ]`
- [ ] ตั้งค่า Cloudflare R2 Bucket เมื่อใช้พื้นที่เกิน Free Tier 1GB ของ Supabase Storage

---

## Phase 3: Review & Approval Studio + Content Calendar

### ทำเสร็จแล้ว `[x]`
- [x] หน้าสร้างแคมเปญ (`/campaigns/new`): อัปโหลดรูปเดี่ยว/Carousel (เรียงลำดับได้), ปุ่มแพลตฟอร์มสีประจำแบรนด์ (LI/X/FB/IG), เลือกภาษา, กำหนด Angle แยกแพลตฟอร์ม และ Fit Mode
- [x] หน้า Review Studio (`/campaigns/[id]`): แก้ไขแคปชัน, แท็บ `Brief & Source` (แก้บรีฟและสั่ง Regenerate ทั้ง 4 SNS ได้), Live X Weighted Counter, NG Words Alert, Interactive Focal Point Picker, สลับ Fit Mode/Aspect Ratio
- [x] **Japanese Review & Team Approval Workflow**:
  - ช่อง **Review / Japanese Proofread Notes** แยกต่อแพลตฟอร์ม พร้อมไอคอนแจ้งเตือนบนแท็บแพลตฟอร์มที่มีโน้ต
  - **AI Original vs Edited Diff** เทียบข้อความต้นฉบับจาก AI กับที่แก้ไขแล้ว พร้อมปุ่ม Reset กลับเป็น AI Original
  - แสดงชื่อผู้กดอนุมัติ (`Approved by <email>`) อัตโนมัติเมื่อกด Approve
- [x] Authentic 4-Platform Social Feed Mockups (`SocialFeedMockup`): LinkedIn (`さらに表示`), X (1/2/3/4 grid), Facebook, Instagram (Carousel + เตือน URL ดิบ)
- [x] โหมด **`4SNS一括プレビュー`** (Side-by-Side 2×2 Grid) และ Live Feed Preview ในโหมดแก้ไข
- [x] หน้า Dashboard (`/`) พร้อมสลับมุมมอง **`リスト`** ↔ **`カレンダー`** รายเดือน (`日〜土`) + ฟิลเตอร์แพลตฟอร์ม + ปุ่ม **Delete / Duplicate** แคมเปญ
- [x] **Calendar Drag & Drop Rescheduling**: ลากวางการ์ดโพสต์ที่ตั้งเวลาไว้บนปฏิทินเพื่อเปลี่ยนวันโพสต์ได้โดยตรง (คงเวลาเดิมไว้)
- [x] **Review Studio Image Management (`/api/campaigns/[id]/media`)**: อัปโหลดรูปเพิ่มเติม, ลบรูป, **ลากวางเรียงลำดับรูป (Drag & Drop)** พร้อมป้ายเลขลำดับ (`1 · Cover`, `2`, `3`...) และปุ่มสำรอง `←`/`→`, และ **Interactive Visual Image Cropper** (ลากมุมกรอบครอป, `Free / Original / 1:1 / 4:5 / 3:4 / 4:3 / 16:9 / 9:16`, หมุน 90°, สไลเดอร์ปรับเอียง `-45°..+45°`, และพลิกซ้าย-ขวา) ประมวลผลจริงด้วย Sharp
- [x] **Manual Caption Mode vs AI Generate Mode**: สลับเลือกระหว่างให้ AI เจนจากบรีฟ หรือเขียนแคปชัน + Hashtags เอง (ข้ามการเรียก AI copy & Vision 100%, 0 tokens)
- [x] **Fit Mode Creative Controls & 1-Click Image Export (`/api/campaigns/[id]/variants/[variantId]/download`)**: เพิ่มคำอธิบาย JA/EN ชัดเจนสำหรับ `Smart Crop`, `Blur Pad`, `Solid Pad`, ปุ่มลัด **Focal Point Presets** (`Center`, `Top / Face`, `Left`, `Right`), ตัวปรับ **Blur Strength / Background Brightness**, ตัวเลือก **Frame Background Color Swatches + Color Picker + Frame Margin (`0% / 4% / 8% / 14%`)**, และปุ่ม **Download / Download All Selected** แบบทีละไฟล์ (ไม่สร้าง `.zip` อัตโนมัติ)
- [x] **Dual Preview Reading Modes (`Feed View Collapsed` vs `Full Reading`)**: สลับดูได้ทั้งมุมมองแบบย่อบนฟีดจริง (ตัดบรรทัด/ตัวอักษรตามลิมิต LinkedIn / Facebook / Instagram / X พร้อมปุ่ม `さらに表示 / もっと見る / 続きを読む`) และแบบอ่านเต็ม (`Full Reading`) ทั้งในโหมด `4SNS一括プレビュー` และ `Feed Preview` รายแพลตฟอร์ม พร้อมป้ายสถานะ `Folded` / `Fits in feed` และปุ่มสลับรายใบ
- [x] **UX/UI & WCAG 2.1 AA Accessibility Audit Fixes**: ปรับ Sidebar ให้รองรับมือถือ/แท็บเล็ตด้วย Sticky Header + Slide-over Drawer (`role="dialog"`, `Escape`), เพิ่ม Skip Link + Landmarks (`<main id="main-content">`, `aria-current="page"`), เพิ่ม `:focus-visible` + `prefers-reduced-motion` + `color-scheme: light`, เชื่อม `<label htmlFor>` ในหน้า Login, เพิ่ม `role="dialog"` / `Escape` / `aria-label` ใน Visual Cropper, และปรับ Contrast สีเทา (`text-zinc-400` → `text-zinc-500`) + `aria-live` / `aria-label` ใน Review Studio
- [x] **Review Studio & Dashboard UX Polish**: เพิ่ม **Floating Toast** มุมขวาล่าง (ปิดอัตโนมัติใน 4 วิ), **Unsaved Changes Badge** บนแท็บแพลตฟอร์มและปุ่ม Save, ปุ่ม **1-Click Copy Post** (คัดลอกแคปชัน + Hashtags), ยุบเครื่องมือรอง (`Review Notes`, `AI Regenerate`, `Simulate Error`) เป็นแถบพับ/เปิด พร้อม **Sticky Bottom Action Bar** (`Save` / `Approve` / `Publish`), และทำให้ `Weekly Planner` กับ `Weekly Report` บนหน้า Dashboard พับเริ่มต้นเพื่อให้เห็นแคมเปญและปฏิทินทันที
- [x] **Performance Quick Wins (Latency & Bundle)**: ตั้ง Vercel Function Region เป็น `sin1` (Singapore ใกล้ Supabase) ใน `vercel.json`, เพิ่ม `listCampaignSummaries()` แบบเบาสำหรับหน้า Dashboard, เพิ่ม Skeleton `loading.tsx` ทั้ง `/` และ `/campaigns/[id]`, ส่ง `initialNdaTerms` จาก Server Component (ลด Client Waterfall), Lazy-load `VisualImageCropper` ด้วย `next/dynamic`, รัน Sharp แปลงรูปหลายแพลตฟอร์มแบบขนาน (`Promise.all`), และเปิด `Cache-Control: immutable` + `loading="lazy" decoding="async"` ให้รูปที่ประมวลผลแล้ว

### ยังไม่ได้ทำ `[ ]`
- *(ครบทุกฟีเจอร์หลักใน Phase 3 แล้ว)*

---

## Phase 4: Publishing Engine, Live Adapters & OAuth 2.0

### ทำเสร็จแล้ว `[x]`
- [x] เข้ารหัส OAuth Token ด้วย AES-256-GCM (`src/lib/crypto.ts`)
- [x] เก็บ Connections (`personal_test` / `company` / `sandbox`) และ Publish Logs (`src/lib/publish-store.ts`)
- [x] Publisher Adapter Pattern (`src/lib/publishers/`) + Smart per-platform routing (`Live` เมื่อมี Token จริง, `Dry-Run` → `/sandbox` เมื่อยังไม่เชื่อม)
- [x] **Multi-Image Live Publishing**:
  - `FacebookLiveAdapter` (1 รูปผ่าน `/photos`, 2–10 รูปผ่าน `published=false` + `attached_media` บน `/feed` + ดึง `permalink_url` อัตโนมัติ)
  - `LinkedInLiveAdapter` (1 รูปผ่าน `content.media`, 2–9 รูปผ่าน `content.multiImage`)
  - `XLiveAdapter` (v2 media upload สูงสุด 4 รูปพร้อม fallback ข้อความ)
  - `InstagramLiveAdapter` (Single / Carousel / Reels + `waitForIgContainer` polling)
- [x] **1-Click OAuth 2.0 Start & Callback Routes** (`/api/oauth/[platform]/start` & `/callback`) รองรับ Meta FB/IG, LinkedIn, และ X (PKCE)
- [x] **Token Expiry Health Badge** ในหน้า Connections Manager (เตือนสีเหลืองเมื่อเหลือ ≤ 7 วัน, แดงเมื่อหมดอายุ)
- [x] Automated Cron Scheduler (`GET`/`POST /api/scheduler/run` + `vercel.json` รายวัน `0 9 * * *` สำหรับ Vercel Hobby Free)
- [x] หน้า Connections Manager (`/settings/connections`) พร้อมคู่มือขอคีย์แบบ 2 ภาษา (JA/EN)

- [x] **Auto-Refresh OAuth Token** (`src/lib/oauth-refresh.ts`, `/api/connections/[platform]/refresh`): เก็บ `refresh_token_enc` (X & LinkedIn), ต่ออายุอัตโนมัติใน Cron Scheduler และก่อนยิง Live Publish (เมื่อใกล้หมดอายุ ≤ 5 นาที) พร้อมปุ่ม `Refresh Token` ในหน้า Connections
- [x] **GitHub Actions 15-Minute Auto-Scheduler** (`.github/workflows/scheduled-publish.yml` calling `/api/scheduler/run` every 15 min)
- [x] **Team Audit Log** (`src/lib/audit-store.ts`, `supabase/migrations/0005_audit_logs.sql`, `/api/audit-logs`, Connections page table)

- [x] **Team Webhook Notifier Engine** (`src/lib/notifier.ts` supporting Discord & Slack via `NOTIFY_WEBHOOK_URL`)

### ยังไม่ได้ทำ `[ ]`
- [ ] ตั้งค่า OAuth App Env Vars (`META_APP_ID`/`SECRET`, `LINKEDIN_CLIENT_ID`/`SECRET`, `X_CLIENT_ID`/`SECRET`) ใน Vercel หากต้องการเปิดใช้ปุ่ม `1-Click OAuth`
- [ ] ยื่นขอ Meta App Review / LinkedIn Marketing API สำหรับบัญชีบริษัท `alt-design-office.tech` และสลับ `APP_PUBLISH_MODE=live`

---

## Phase 5: Video / Reels Support & Live Engagement Analytics

### ทำเสร็จแล้ว `[x]`
- [x] ติดตั้ง `ffmpeg-static` และสร้าง FFmpeg Smart Video Processor (`src/lib/video-processor.ts`): `smart_crop`, `blur_pad`, `solid_pad` (9:16 / 4:5 / 1:1 / 16:9, H.264 + AAC, max 60s)
- [x] รองรับอัปโหลดไฟล์วิดีโอ (MP4 / MOV / WebM ≤ 50MB) ใน `New Campaign` และ Video Player / `REELS` badge ใน Review Studio & Feed Mockup
- [x] **Publishing Performance Analytics** บน Dashboard ดึงข้อมูลจริงจาก `publish_logs`
- [x] **Live Engagement Analytics Sync** (`src/lib/analytics-fetcher.ts`, `src/lib/analytics-store.ts`, `/api/analytics/sync`): ดึง Likes / Comments / Shares / Impressions / Clicks จริงจาก FB, IG, X, LinkedIn พร้อม Top Performing Posts & ปุ่ม `Learn Style`

### ยังไม่ได้ทำ `[ ]`
- [ ] แยกงานแปลงวิดีโอ (FFmpeg) ไปรันบน **Dedicated Worker (Cloud Run / VPS)** เมื่อขึ้น Production จริง (เลื่อนไว้ตามแผน — เน้นรูปก่อน)
- [ ] เพิ่ม Auto-Subtitle / Caption Burn-in และ Video Thumbnail Picker ด้วย AI + FFmpeg
- [ ] อัปโหลดวิดีโอแบบ Multipart/Chunked ขึ้น Live Social API (X Media Upload, LinkedIn Videos API, IG Reels)
- [ ] เพิ่มสิทธิ์ `read_insights` บน Facebook Page Token หากต้องการดู Impressions / Link Clicks เพิ่มเติม

---

## Phase 6: Future Roadmap — Knowledge Base & Automated Creative Studio (วางแผนไว้ล่วงหน้า / ยังไม่ได้เริ่มทำ)

### 6.1 Marketing & Japanese Knowledge Base (คลังความรู้ฝั่ง Marketing & ภาษาญี่ปุ่น)
- [x] **Glossary & Japanese Style Dictionary + Marketing Playbook Foundation (`/knowledge`)**: หน้าจัดการคลังความรู้ (`src/app/knowledge/page.tsx`, `src/lib/knowledge-store.ts`, `supabase/migrations/0004_knowledge_base.sql`) แยกหมวด `Marketing Playbook`, `JP Glossary`, `Case Study`, `Client NDA`
- [ ] **Auto-RAG Context Injection (Vector Search)**: ค้นหาเชิงความหมาย (Embeddings) เพื่อดึงเฉพาะส่วนที่เกี่ยวข้องกับบรีฟมาเสริมให้ AI อัตโนมัติเมื่อคลังความรู้มีขนาดใหญ่ (ตอนนี้ดึงรายการ `Approved-for-Media` ล่าสุดสูงสุด 6 รายการอัตโนมัติแล้ว)

### 6.2 Automated Image Layout & Design Composition (ระบบอัตโนมัติในการจัดวางรูป)
- [ ] **Auto-Layout & Carousel Cover Generator**: จัดวางรูปภาพอัตโนมัติแบบ Collage / Before-After / Title Card พร้อมโลโก้, สีแบรนด์, และ Safe-Zone ไม่ให้ข้อความทับจุดโฟกัส (`focalX, focalY`)
- [ ] **Brand Template Automation (Canva Autofill / Figma API)**: ส่งข้อความและรูปภาพไปเติมลงเทมเพลตสไลด์ Carousel ตามเลย์เอาต์ของทีมดีไซน์อัตโนมัติ

### 6.3 Automated Video & AI Video Generation Pipeline (ทำคลิป & แจกจ่ายให้ AI สร้างวิดีโออัตโนมัติ)
- [ ] **Auto Slideshow / Motion Reels Generator**: เปลี่ยนชุดรูปภาพ + บรีฟ เป็นคลิปสั้น 9:16 พร้อม Motion, เพลงประกอบ (BGM), และซับไตเติลภาษาญี่ปุ่นอัตโนมัติ
- [ ] **AI Video Generation Orchestrator**: แตกบรีฟเป็น Storyboard / Video Prompt แล้วแจกจ่ายไปยัง AI Video APIs (เช่น Veo / Kling / Runway) เพื่อสร้างคลิปสื่อประกอบโพสต์อัตโนมัติ
- [ ] **Dedicated Video Render Worker & Live Video Distribution**: รัน FFmpeg / Video Queue บน Cloud Run หรือ VPS แยกจาก Vercel Serverless และอัปโหลดวิดีโอขึ้น Live APIs ทั้ง 4 แพลตฟอร์มอัตโนมัติ

---

## Phase 7: Long-Term Vision — Executive ChatGPT Command & Confidentiality Guardrails (แผนระยะยาว / ยังไม่เริ่มพัฒนา)

### 7.1 ChatGPT / Conversational Intake (สั่งงานผ่าน ChatGPT ได้โดยตรง)
- [x] **Executive ChatGPT Intake API + OpenAPI 3.1 Schema** (`/api/intake/draft` with Bearer `INTAKE_API_KEY` + NDA guardrail + forced `in_review`, `/api/intake/openapi.json`)
- [x] **URL-to-Campaign** (`src/lib/url-extractor.ts` with SSRF protection, `/api/campaigns/from-url`, `New Campaign` import bar + query prefill)
- [x] **AI Weekly Content Planner** (`/api/campaigns/weekly-plan`, `WeeklyPlannerPanel` on Dashboard)
- [x] **AI Weekly Executive Summary Report** (`/api/analytics/weekly-report`, `WeeklyReportPanel` with Copy/Download Markdown)
- [x] **Automated Unit Test Suite** (`npm test` via `node --test tests/core-logic.test.ts`)

### 7.2 Grounded Web Research + Approved Company Knowledge
- [ ] **Web Research Agent with Source Citations**: ค้นหาข้อมูล/เทรนด์ล่าสุดจากออนไลน์พร้อมแนบลิงก์แหล่งอ้างอิงทุกข้อ เพื่อลดความเสี่ยงข้อมูลผิดพลาด (Hallucination)
- [ ] **Approved Case Study & Service Grounding**: เชื่อมข้อมูลบริการและผลงานที่บริษัทอนุญาตให้เผยแพร่ได้เท่านั้น มาผสานกับข้อมูลที่ค้นพบ

### 7.3 Client Confidentiality & Publishable-Only Security Guardrails (ระบบความปลอดภัยข้อมูลลูกค้า & NDA)
- [x] **Media-Safe Classification (`Approved-for-Media` vs `Internal` vs `NDA / Confidential`)**: บังคับกรองให้ AI Pipeline ดึงได้เฉพาะรายการ `approved_for_media` เท่านั้น (บล็อก `internal` และ `nda_confidential` จาก prompt 100%)
- [x] **Pre-Publish PII & NDA Leak Scanner** (`src/lib/security-scanner.ts` + `Review Studio`): สแกนข้อความก่อนโพสต์ (0 AI Tokens) เพื่อเตือนอีเมล, เบอร์โทร, URL ภายใน/staging, และชื่อลูกค้า/แท็กติด NDA อัตโนมัติ
- [x] **Mandatory Human Approval Gate & Audit Trail**: ทุกคำสั่งที่มาจาก ChatGPT จะถูกบังคับเข้าสถานะ `in_review` เสมอ (ห้าม Auto-Publish โดยไม่มีคนตรวจสอบ) พร้อมส่งแจ้งเตือนทีม Marketing / ผู้เชี่ยวชาญญี่ปุ่นผ่าน `src/lib/notifier.ts` และเก็บ Audit Log ครบวงจร
