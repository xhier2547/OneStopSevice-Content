import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getR2Client, getR2PublicUrl, isR2Configured } from "@/lib/r2";
import {
  createAdminSupabaseClient,
  getSupabaseStorageBucket,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

const LOCAL_UPLOAD_ROOT = path.join(process.cwd(), "public", "uploads");

export type StorageProvider = "r2" | "supabase" | "local";

export function getStorageProvider(): StorageProvider {
  if (isR2Configured()) return "r2";
  if (isSupabaseAdminConfigured()) return "supabase";
  return "local";
}

function normalizeKey(key: string): string {
  const cleaned = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.includes("..")) {
    throw new Error(`Invalid storage key: ${key}`);
  }
  return cleaned;
}

export function getMediaUrl(key: string): string {
  const cleanKey = normalizeKey(key);
  const provider = getStorageProvider();

  if (provider === "r2") {
    return getR2PublicUrl(cleanKey);
  }
  if (provider === "supabase") {
    const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")
      .trim()
      .replace(/\/+$/, "");
    const bucket = getSupabaseStorageBucket();
    return `${base}/storage/v1/object/public/${bucket}/${cleanKey}`;
  }
  return `/uploads/${cleanKey}`;
}

export async function saveMediaBuffer(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const cleanKey = normalizeKey(key);
  const provider = getStorageProvider();

  if (provider === "r2") {
    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) {
      throw new Error("R2_BUCKET_NAME is not configured.");
    }
    await getR2Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
        Body: buffer,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    return getR2PublicUrl(cleanKey);
  }

  if (provider === "supabase") {
    const supabase = createAdminSupabaseClient();
    const bucket = getSupabaseStorageBucket();
    const { error } = await supabase.storage
      .from(bucket)
      .upload(cleanKey, buffer, {
        contentType,
        cacheControl: "31536000",
        upsert: true,
      });
    if (error) {
      throw new Error(`Supabase Storage upload error: ${error.message}`);
    }
    return getMediaUrl(cleanKey);
  }

  const filePath = path.join(LOCAL_UPLOAD_ROOT, cleanKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, buffer);
  return `/uploads/${cleanKey}`;
}

export async function readMediaBuffer(key: string): Promise<Buffer> {
  const cleanKey = normalizeKey(key);
  const provider = getStorageProvider();

  if (provider === "r2") {
    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) {
      throw new Error("R2_BUCKET_NAME is not configured.");
    }
    const response = await getR2Client().send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
      })
    );
    if (!response.Body) {
      throw new Error(`Empty response body for key: ${cleanKey}`);
    }
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  if (provider === "supabase") {
    const supabase = createAdminSupabaseClient();
    const bucket = getSupabaseStorageBucket();
    const { data, error } = await supabase.storage
      .from(bucket)
      .download(cleanKey);
    if (error || !data) {
      throw new Error(
        `Supabase Storage download error: ${error?.message ?? "Not found"}`
      );
    }
    return Buffer.from(await data.arrayBuffer());
  }

  const filePath = path.join(LOCAL_UPLOAD_ROOT, cleanKey);
  return readFile(filePath);
}
