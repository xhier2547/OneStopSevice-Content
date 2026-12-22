import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getR2Client, getR2PublicUrl, isR2Configured } from "@/lib/r2";

const LOCAL_UPLOAD_ROOT = path.join(process.cwd(), "public", "uploads");

function normalizeKey(key: string): string {
  const cleaned = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.includes("..")) {
    throw new Error(`Invalid storage key: ${key}`);
  }
  return cleaned;
}

export function getMediaUrl(key: string): string {
  const cleanKey = normalizeKey(key);
  if (isR2Configured()) {
    return getR2PublicUrl(cleanKey);
  }
  return `/uploads/${cleanKey}`;
}

export async function saveMediaBuffer(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const cleanKey = normalizeKey(key);

  if (isR2Configured()) {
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
      })
    );
    return getR2PublicUrl(cleanKey);
  }

  const filePath = path.join(LOCAL_UPLOAD_ROOT, cleanKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, buffer);
  return `/uploads/${cleanKey}`;
}

export async function readMediaBuffer(key: string): Promise<Buffer> {
  const cleanKey = normalizeKey(key);

  if (isR2Configured()) {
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

  const filePath = path.join(LOCAL_UPLOAD_ROOT, cleanKey);
  return readFile(filePath);
}
