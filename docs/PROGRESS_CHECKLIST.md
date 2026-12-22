# Progress Checklist — `alt-design-office.tech` AI Marketing Content Hub

อัปเดตล่าสุด: **Phase 5 เสร็จสิ้น (โหมด Local-First ใช้งานครบทุก Flow แล้ว)**

สัญลักษณ์:
- `[x]` ทำเสร็จแล้วและผ่าน `npm run lint` + `npm run build`
- `[ ]` ยังไม่ได้ทำ / รอต่อบริการจริงหรือทำใน Production hardening

---

## Phase 1: Project Foundation & Data Layer

### ทำเสร็จแล้ว `[x]`
- [x] Setup Next.js 16 (App Router, TypeScript, Tailwind CSS v4, ESLint, `cacheComponents`)
- [x] บันทึก Master Plan ใน [MASTER_PLAN.md](MASTER_PLAN.md)
- [x] สร้าง `.env.example` สำหรับ Supabase, Cloudflare R2, Gemini API, `TOKEN_ENCRYPTION_KEY`, `APP_PUBLISH_MODE`
- [x] ออกแบบ SQL Schema & Migration ครบ 6 ตาราง + RLS + Default Seed ใน [0001_initial_schema.sql](../supabase/migrations/0001_initial_schema.sql)
- [x] สร้าง Domain Types & Platform Media Specs (`PLATFORM_SPECS`) ใน `src/types/domain.ts`
- [x] สร้างตัวนับตัวอักษรญี่ปุ่นสำหรับ X (`countXWeightedChars`: ญี่ปุ่น/Emoji=2, URL=23) และตัวตรวจ NG Words (`findNgWords`) ใน `src/lib/x-text.ts`
- [x] สร้าง App Shell + Sidebar + Status Badges (`src/components/layout/app-shell.tsx`)
- [x] สร้างหน้า Brand Voice & Guidelines Manager (`/brand-voice`) + API `/api/brand-guidelines` พร้อม Live Japanese Copy Tester
- [x] สร้าง Supabase Client/Server helpers และ Cloudflare R2 S3 Presigner helper

### ยังไม่ได้ทำ `[ ]`
- [ ] สร้างโปรเจกต์ Supabase จริง, รัน Migration `0001_initial_schema.sql` และกรอก `.env.local`
- [ ] สร้างหน้า **Login / Internal Auth UI** (Supabase Auth) สำหรับล็อกอินพนักงานภายในบริษัท
- [ ] สลับ `campaign-store.ts` และ `publish-store.ts` จาก JSON Local Fallback (`.local-data/`) ไปอ่าน/เขียนตาราง Supabase PostgreSQL เมื่อต่อฐานข้อมูลจริง

---

## Phase 2: AI Copywriting & Smart Media Pipeline

### ทำเสร็จแล้ว `[x]`
- [x] ติดตั้ง `@google/genai` และ `sharp`
- [x] สร้าง Unified Storage (`src/lib/storage.ts`): ใช้ Cloudflare R2 เมื่อตั้งค่า หรือเก็บใน `public/uploads/` เมื่อรัน Local
- [x] สร้าง Sharp Smart Media Processor (`src/lib/media-processor.ts`): `smart_crop` (ตาม `focalX, focalY`), `blur_pad`, `solid_pad` (สีแบรนด์)
- [x] สร้าง Gemini AI Service (`src/lib/ai/gemini.ts`) ใช้ `gemini-2.5-flash` (Structured JSON Copy Adaptation + Vision Focal Point Detection) พร้อม Japanese Adaptation Fallback เมื่อยังไม่ใส่ `GEMINI_API_KEY`
- [x] สร้าง API Routes ครบ 5 เส้น (`POST/GET /api/campaigns`, `GET /api/campaigns/[id]`, `PATCH /posts/[platform]`, `POST /posts/[platform]/regenerate`, `PATCH /variants/[variantId]`)

### ยังไม่ได้ทำ `[ ]`
- [ ] ใส่ `GEMINI_API_KEY` จริงใน `.env.local` เพื่อทดสอบคุณภาพภาษาญี่ปุ่นและการหาจุดโฟกัสจาก `gemini-2.5-flash`
- [ ] ตั้งค่า Cloudflare R2 Bucket + Public Domain (`R2_PUBLIC_BASE_URL`) สำหรับส่ง URL ให้ Instagram Graph API

---

## Phase 3: Review & Approval Studio + Content Calendar

### ทำเสร็จแล้ว `[x]`
- [x] หน้าสร้างแคมเปญ (`/campaigns/new`): กรอกบรีฟญี่ปุ่น, ปุ่มサンプルブリーフ, อัปโหลดรูปเดี่ยว/Carousel (เรียงลำดับได้), เลือกแพลตฟอร์มและ Fit Mode
- [x] แก้บั๊กปุ่มค้าง `画像解析・リサイズ・生成中...` หลังสร้างแคมเปญและกลับมาเปิดหน้าเดิม
- [x] หน้า Review Studio (`/campaigns/[id]`): แก้ไขแคปชันญี่ปุ่น, Regenerate รายแพลตฟอร์ม, Live X Weighted Counter, NG Words Alert, Interactive Focal Point Picker, สลับ Fit Mode/Aspect Ratio และเลือกไม่เกิน 4 รูปสำหรับ X
- [x] Authentic 4-Platform Social Feed Mockups (`SocialFeedMockup`): LinkedIn (`さらに表示`), X (1/2/3/4 grid), Facebook, Instagram (Carousel + เตือน URL ดิบ)
- [x] โหมด **`4SNS一括プレビュー`** (Side-by-Side 2×2 Grid) และ Live Feed Preview ในโหมดแก้ไข
- [x] หน้า Dashboard (`/`) พร้อมสลับมุมมอง **`リスト`** ↔ **`カレンダー`** รายเดือน (`日〜土`) + ฟิลเตอร์แพลตฟอร์ม + ลิงก์เปิดตรงไปยัง `?platform=...`

### ยังไม่ได้ทำ `[ ]`
- [ ] ลากและวาง (Drag & Drop) เปลี่ยนวันโพสต์บนปฏิทินโดยตรง (ตอนนี้เปลี่ยนเวลาผ่านหน้า Review Studio)
- [ ] ปุ่มลบ / Duplicate แคมเปญใน Dashboard

---

## Phase 4: Publishing Engine & Social API Adapters

### ทำเสร็จแล้ว `[x]`
- [x] เข้ารหัส OAuth Token ด้วย AES-256-GCM (`src/lib/crypto.ts`)
- [x] เก็บ Connections (`personal_test` / `company` / `sandbox`) และ Publish Logs (`src/lib/publish-store.ts`)
- [x] Publisher Adapter Pattern (`src/lib/publishers/`):
  - `MockDryRunAdapter` (ตรวจ X 280-weight, Max Images, จำลอง Error 503 ได้)
  - `LinkedInLiveAdapter` (รองรับทั้ง `urn:li:person:...` และ `urn:li:organization:...`)
  - `XLiveAdapter` (OAuth 2.0 Bearer Token)
  - `FacebookLiveAdapter` (Graph API v21.0)
  - `InstagramLiveAdapter` (2-step Container Create + Publish)
- [x] API Routes: `/publish`, `/api/scheduler/run`, `/api/connections`, `/api/connections/[platform]`
- [x] หน้า Connections Manager (`/settings/connections`): คู่มือเชื่อมต่อบัญชีส่วนตัว, ปุ่ม `Sandbox接続`, ฟอร์มลงทะเบียน Token แบบเข้ารหัส, ปุ่ม `Run Due Scheduled Posts`, และตาราง Recent Publish Logs
- [x] ปุ่ม **`Publish Now (Dry-Run)`**, **`失敗テスト`**, **`Retry Publish`** และแบนเนอร์สถานะในหน้า Review Studio

### ยังไม่ได้ทำ `[ ]`
- [ ] ทำ OAuth 2.0 Authorization Code Redirect Flow อัตโนมัติ (ตอนนี้กรอก Access Token ผ่านฟอร์มที่เข้ารหัสแล้ว)
- [ ] ตั้งค่า **Background Cron / Worker** (เช่น Trigger.dev, Inngest, หรือ Vercel Cron) เพื่อเรียก `runDueScheduledPosts()` อัตโนมัติทุกนาที
- [ ] ระบบ **Auto-Refresh OAuth Token** ก่อนหมดอายุ (เช่น LinkedIn 60 วัน, X refresh token)
- [ ] ยื่นขอ Meta App Review / LinkedIn Marketing API สำหรับบัญชีบริษัท `alt-design-office.tech` และสลับ `APP_PUBLISH_MODE=live`

---

## Phase 5: Video / Reels Support & Analytics

### ทำเสร็จแล้ว `[x]`
- [x] ติดตั้ง `ffmpeg-static` และตั้งค่า `serverExternalPackages: ["ffmpeg-static", "sharp"]` ใน `next.config.ts`
- [x] อัปเดต `PlatformSpec` (`videoDefaultAspectRatio` / `videoAlternateRatios`), `Campaign["postType"]` (`"video"`), และ SQL Migration (`media_type`)
- [x] สร้าง FFmpeg Smart Video Processor (`src/lib/video-processor.ts`): รองรับ `smart_crop` (ตาม `focalX, focalY`), `blur_pad`, `solid_pad` (9:16 / 4:5 / 1:1 / 16:9, H.264 + AAC, max 60s)
- [x] รองรับอัปโหลดไฟล์วิดีโอ (MP4 / MOV / WebM ≤ 50MB) ใน `POST /api/campaigns` และแปลงซ้ำใน `PATCH /api/campaigns/[id]/variants/[variantId]`
- [x] อัปเดต UI รองรับวิดีโอใน New Campaign Form, Review Studio (Video Player + Video Aspect Ratios + Focal Presets), และ Social Feed Mockups (ป้าย `REELS` บน IG/FB)
- [x] สร้าง **Publishing Performance Analytics** บน Dashboard (`src/components/dashboard/analytics-summary.tsx`) ดึงข้อมูลจริงจาก Publish Logs (Total Published, Success Rate, กราฟแท่งแยก 4 แพลตฟอร์ม, Dry-Run vs Live) + กรอบเตรียมเชื่อม Engagement Metrics

### ยังไม่ได้ทำ `[ ]`
- [ ] ดึง **Live Engagement Metrics** (Impressions, Engagement Rate, Link Clicks) จาก Meta Insights / LinkedIn Analytics / X API v2
- [ ] แยกงานแปลงวิดีโอ (FFmpeg) ไปรันบน **Dedicated Worker (Cloud Run / VPS)** เมื่อขึ้น Production จริง (เพราะ Vercel Serverless จำกัดขนาด/timeout)
- [ ] เพิ่ม Auto-Subtitle / Caption Burn-in และ Video Thumbnail Picker ด้วย Gemini + FFmpeg
- [ ] อัปโหลดวิดีโอแบบ Multipart/Chunked ขึ้น Live Social API (X Media Upload, LinkedIn Videos API, IG Reels Container)
