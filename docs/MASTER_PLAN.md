# Master Plan: `alt-design-office.tech` AI Marketing Content Hub

ระบบ AI Automation สำหรับปรับแต่งและเผยแพร่ Marketing Content ของ **alt-design-office.tech** ไปยัง 4 แพลตฟอร์มหลัก (**LinkedIn**, **X**, **Facebook**, **Instagram**) โดยทีม Marketing กรอกข้อมูลต้นฉบับเป็นภาษาญี่ปุ่น (`日本語`) และอัปโหลดรูปภาพไว้ที่ตัวกลาง จากนั้นระบบจะเกลาข้อความภาษาญี่ปุ่นและปรับสัดส่วนสื่อให้เหมาะกับแต่ละแพลตฟอร์มอัตโนมัติ พร้อมคง Mood & Tone ของแบรนด์ให้เป็นหนึ่งเดียว

---

## 1. Requirements Summary

| หัวข้อ | รายละเอียด |
| :--- | :--- |
| **Content Hub (ตัวกลาง)** | **Custom Web Dashboard** (Next.js App Router) สำหรับรับบรีฟ อัปโหลดสื่อ รีวิว/แก้ไขข้อความและจุดครอป อนุมัติ และตั้งเวลาโพสต์ |
| **ช่องทางเป้าหมาย (4 Platforms)** | LinkedIn (Company Page), X, Facebook (Page), Instagram (Business) |
| **ภาษา (Language)** | **Input:** ภาษาญี่ปุ่น (`日本語`) จากทีม Marketing → **Output:** ภาษาญี่ปุ่นธรรมชาติ ปรับ Mood, Tone, ระดับความสุภาพ (敬語) และโครงสร้างให้เหมาะกับแต่ละแพลตฟอร์ม |
| **AI Engine** | **Gemini API** (`@google/genai` SDK) Native Multimodal วิเคราะห์รูป/วิดีโอเพื่อหาจุดโฟกัส (Focal Point) และเกลา Copy เป็น Structured JSON |
| **การปรับสื่อ (Media Pipeline)** | **Smart Resize & Spec** รองรับ 2 โหมดเลือกได้รายไฟล์: (1) Smart Focal Crop (AI หาจุดเด่น + คนลากขยับในหน้า Review ได้) และ (2) Blur / Brand-Color Padding |
| **รูปแบบโพสต์ (Post Formats)** | **Phase 1 (MVP):** Single Image & Multi-Image Carousel (วางโครงสร้าง Pipeline รองรับ Short Video / Reels ใน Phase 2/5) |
| **การอนุมัติและโพสต์จริง** | **Human-in-the-Loop + Schedule/Auto-Post** ต่อ Official API ตรงผ่าน **Adapter Pattern** (มี Dry-Run / Sandbox Mode ระหว่างรอ App Review) |
| **Brand Voice & Auth** | มีหน้า **Brand Voice & Guidelines Manager** ให้ทีมปรับแก้เองผ่าน UI ได้ + Internal Auth ภายในบริษัท (ทุกคนในทีมสิทธิ์เท่ากัน) |
| **Infrastructure** | **Cloud Managed Stack:** Next.js (Vercel) + Supabase (PostgreSQL + Auth) + Cloudflare R2 (Storage) + Background Worker (Trigger.dev / Inngest) |

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph UI["Custom Web Dashboard (Next.js App Router)"]
        A1["1. Brief & Media Upload (/campaigns/new)"]
        A2["2. Review & Approve Studio (/campaigns/[id])"]
        A3["3. Brand Guidelines Manager (/brand-voice)"]
        A4["4. Connections & Queue (/settings/connections)"]
    end

    subgraph Core["Backend & Storage"]
        DB[("Supabase PostgreSQL + Auth")]
        R2[("Cloudflare R2 (Raw & Processed Media)")]
    end

    subgraph AI["AI & Media Pipeline (Background Jobs)"]
        G["Gemini API (@google/genai)<br/>1. Vision Focal Point Detection<br/>2. Unified JP Copy Adaptation (JSON)"]
        IMG["Media Processor (Sharp)<br/>Smart Focal Crop / Blur-Brand Pad<br/>+ Platform Spec Compression"]
    end

    subgraph Pub["Publishing Engine (Adapter Pattern)"]
        Q["Scheduler / Cron Worker"]
        AD["Platform Adapters (Dry-Run / Live)"]
        LI["LinkedIn Posts API"]
        X["X API v2 + Media Upload"]
        FB["Meta Graph API (Facebook)"]
        IG["Meta Graph API (Instagram)"]
    end

    A1 --> R2
    A1 --> DB
    A1 --> G
    A3 --> DB
    DB --> G
    G --> IMG
    R2 --> IMG
    IMG --> R2
    IMG --> DB
    DB --> A2
    A2 -->|"Approve & Schedule"| DB
    DB --> Q
    Q --> AD
    AD --> LI
    AD --> X
    AD --> FB
    AD --> IG
```

---

## 3. Japanese Mood & Tone Matrix และ Platform Media Specs

### 3.1 Mood & Tone Matrix (Unified Brand Core → Platform-Adapted Japanese)

| Platform | โทนภาษาญี่ปุ่น (敬語 / Tone) | โครงสร้างข้อความ & กฎสำคัญ | ข้อจำกัดทางเทคนิคที่ระบบต้องคุม |
| :--- | :--- | :--- | :--- |
| **LinkedIn** | **ビジネス・丁寧語 (です・ます)** มืออาชีพ น่าเชื่อถือ เน้น Design/Tech Insight & Thought Leadership | เปิดด้วย Hook เชิงคุณค่า → เล่าเบื้องหลัง/ผลลัพธ์ (แบ่งย่อหน้าอ่านง่าย) → ปิดด้วย CTA/คำถามชวนคุย, Hashtag 3–5 คำ | สูงสุด 3,000 ตัวอักษร, เน้น 2–3 บรรทัดแรกก่อนปุ่ม "さらに表示" |
| **X (Twitter)** | **簡潔・スマート** กระชับ ตรงประเด็น ทันสมัย (สุภาพกึ่งเป็นกันเอง) | 1 ไอเดียคมๆ ต่อโพสต์ เว้นบรรทัดอ่านกวาดตาไว Hashtag 1–2 คำ | **Weighted Character Limit:** X นับอักษรญี่ปุ่น (`全角`) = **2 หน่วย** จากลิมิต 280 → คุมไม่ให้เกิน **140 ตัวอักษรญี่ปุ่น** (URL คิดเป็น 23 หน่วย) |
| **Facebook** | **丁寧＋親しみやすい** เป็นกันเอง เล่าเรื่อง (Storytelling) อบอุ่น เข้าถึงง่าย | เกริ่นบริบท/เรื่องราวของโปรเจกต์หรือทีม → รายละเอียดครบถ้วน → ลิงก์/CTA ชัดเจน, Hashtag 2–4 คำ | ใส่ลิงก์ตรงได้โดยไม่ต้องพึ่ง bio link |
| **Instagram** | **世界観重視・ビジュアルファースト** คุมมู้ดดีไซน์ กระชับ อ่านสบายตา | บรรทัดแรกดึงความสนใจ → เว้นวรรค/จัดบรรทัดสวย → ปิดด้วยกลุ่ม Hashtag (ญี่ปุ่น+อังกฤษ) 5–10 คำ | ลิงก์ใน Caption กดไม่ได้ → ปรับ CTA เป็น `プロフィールのリンクから` |

### 3.2 Platform Media Specs (Phase 1: Single Image & Multi-Image Carousel)

| Platform | Aspect Ratio เป้าหมาย | ขนาดแนะนำ (px) | กฎพิเศษสำหรับ Multi-Image Carousel |
| :--- | :--- | :--- | :--- |
| **Instagram** | `4:5` (ค่าเริ่มต้น) / `1:1` | `1080 × 1350` / `1080 × 1080` | สูงสุด 10 รูป — ทุกรูปใน Carousel ต้องสัดส่วนเท่ากันตามรูปแรก |
| **LinkedIn** | `4:5` / `1:1` / `1.91:1` | `1080 × 1350` / `1200 × 1200` | สูงสุด 9 รูป |
| **Facebook** | `4:5` / `1:1` | `1080 × 1350` / `1080 × 1080` | สูงสุด 10 รูป |
| **X (Twitter)** | `16:9` (รูปเดี่ยว) / `1:1` (หลายรูป) | `1200 × 675` / `1200 × 1200` | สูงสุด **4 รูปเท่านั้น** — UI ให้ทีมติ๊กเลือก 4 รูปเมื่อต้นฉบับเกิน |

โหมดจัดการขอบภาพ (`fit_mode`):
- `smart_crop`: ครอปตามจุด `{ focalX, focalY }` จาก Gemini Vision และขยับจุดโฟกัสเองในหน้า Review ได้
- `blur_pad`: คงภาพต้นฉบับเต็มใบ แล้วเติมพื้นหลังเบลอ (Gaussian Blur) จากภาพเดิม
- `solid_pad`: คงภาพต้นฉบับเต็มใบ แล้วเติมพื้นหลังสีแบรนด์ของ `alt-design-office.tech`

---

## 4. Database Schema (Supabase PostgreSQL)

ไฟล์ Migration: `supabase/migrations/0001_initial_schema.sql`

1. **`brand_guidelines`** — เก็บค่าตั้งต้นของ Brand Voice (`brand_name`, `brand_description_jp`, `core_tone_rules_jp`, `ng_words`, `brand_colors`, `platform_rules`, `updated_at`)
2. **`social_connections`** — เก็บ OAuth Tokens ของ 4 แพลตฟอร์ม (เข้ารหัสด้วย AES-256-GCM ก่อนบันทึกลง DB)
3. **`campaigns`** — 1 Content Hub Item (`title`, `raw_brief_jp`, `campaign_goal`, `target_url`, `post_type`, `status`, `created_by`)
4. **`media_assets`** — ไฟล์ต้นฉบับใน R2 พร้อมค่า AI Focal Point (`ai_focal_x`, `ai_focal_y`, `ai_description_jp`)
5. **`platform_posts`** — 1 แคมเปญแตกได้สูงสุด 4 แถว (1 แถวต่อ 1 แพลตฟอร์ม) เก็บ generated/edited caption, hashtags, schedule, approval, publish status และ error log
6. **`platform_media_variants`** — รูปที่ผ่าน `sharp` แล้วแยกตาม `platform_post` (`selected`, `fit_mode`, `focal_x`, `focal_y`, `aspect_ratio`, `processed_r2_key`, `sort_order`)

---

## 5. UI / UX Pages

1. **`/` — Dashboard & Content Pipeline:** ภาพรวมสถานะงาน (Draft / In Review / Scheduled / Published), สรุปโทนและสเปก 4 แพลตฟอร์ม, และ Checklist การตั้งค่าระบบ
2. **`/campaigns/new` — Create Content Hub:** ฟอร์มรับ Raw Brief ภาษาญี่ปุ่น, เป้าหมาย/ลิงก์, อัปโหลดรูปเดี่ยวหรือ Carousel, เลือกแพลตฟอร์มเป้าหมาย (Phase 2)
3. **`/campaigns/[id]` — Review & Approval Studio:** พรีวิว 4 แพลตฟอร์มแบบ Side-by-Side, แก้ไขข้อความญี่ปุ่น, Regenerate รายแพลตฟอร์ม, X Weighted Char Counter & NG Words Checker, Interactive Focal Point Drag & Fit Mode Toggle, X 4-Image Selector, Approve & Schedule (Phase 3)
4. **`/brand-voice` — Brand Voice & Guidelines Manager:** จัดการ Persona, Core Tone, สีแบรนด์สำหรับ Padding, NG Words, กฎรายแพลตฟอร์ม, Few-shot Examples, และ Widget ทดสอบข้อความญี่ปุ่น (Phase 1)
5. **`/settings/connections` — Platform Connections & Health:** จัดการ OAuth ทั้ง 4 แพลตฟอร์ม, วันหมดอายุ Token และสถานะ Dry-Run / Live (Phase 4)

---

## 6. Critical Pitfalls & Mitigations

1. **App Review ใช้เวลานาน (Meta / LinkedIn):** แยก Publisher Adapter เป็น `MockDryRunAdapter` และ `LiveAdapter` ตั้งแต่ต้น เพื่อให้ทดสอบ Pipeline ครบวงจรได้โดยไม่ต้องรอ App Review
2. **Instagram Graph API บังคับ Public HTTPS URL:** อัปโหลดไฟล์ที่ปรับขนาดแล้วขึ้น Cloudflare R2 แล้วส่ง URL ให้ IG Container API พร้อม Poll `status_code=FINISHED` ก่อน Publish
3. **OAuth Token หมดอายุ:** ทำ Background Cron เช็กและ Refresh Token อัตโนมัติ พร้อมแสดงวันหมดอายุใน `/settings/connections`
4. **Serverless Timeout:** แยกงานหนัก (Gemini Vision/Copy + Sharp Resize + Social API Publishing) ออกไปยัง Background Worker (Trigger.dev / Inngest)
5. **Partial Failure (ติดบางช่อง พังบางช่อง):** แยก Job อิสระ 1 Job ต่อ 1 แพลตฟอร์ม พร้อม Exponential Backoff และปุ่ม Retry เฉพาะแพลตฟอร์มที่ล้มเหลว

---

## 7. Phased Implementation Roadmap

- **Phase 1: Project Foundation & Data Layer** *(กำลังดำเนินการ)*
  - Setup Next.js (App Router, TypeScript, Tailwind CSS), Core Types & Utilities (`x-text.ts`), Supabase Schema & Seed Migration, R2 Client, App Shell, และหน้า Brand Voice Manager
- **Phase 2: AI Copywriting & Smart Media Pipeline**
  - เชื่อม Gemini API (`@google/genai`) สำหรับ Structured JP Copy Adaptation & Vision Focal Point Detection
  - สร้าง Sharp Media Processor (`smart_crop`, `blur_pad`, `solid_pad`) พร้อม R2 Upload/Presigned URL API Routes
- **Phase 3: Review & Approval Studio UI**
  - สร้าง `/campaigns/new` และ `/campaigns/[id]` พร้อม Side-by-Side 4-Platform Preview, Inline Editing, Regenerate per platform, Interactive Focal Point Drag, และ X 4-Image Selector
- **Phase 4: Publishing Engine & Social API Adapters**
  - สร้าง Background Scheduler + Adapter Pattern (Dry-Run + Live Adapters สำหรับ LinkedIn, X, Facebook, Instagram) และ OAuth Connection Management
- **Phase 5: Video / Reels Support & Analytics**
  - เพิ่ม FFmpeg Worker สำหรับวิดีโอสั้น (Reels, X, LinkedIn, FB) และดึง Engagement Metrics กลับมาแสดงใน Dashboard
