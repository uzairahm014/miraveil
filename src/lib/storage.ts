import fs from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      "Object storage is not configured. Set S3_BUCKET, S3_PUBLIC_URL, AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY. Uploads are not written to the Vercel filesystem.",
    );
    this.name = "StorageNotConfiguredError";
  }
}

/**
 * Stores an upload in a durable S3-compatible bucket. In local development it
 * falls back to public/uploads so the app still works without cloud keys. On
 * Vercel it refuses to write to the filesystem.
 */
export async function putUpload(buffer: Buffer, key: string, contentType: string): Promise<string> {
  const bucket = process.env.S3_BUCKET;
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

  if (bucket && endpoint && accessKeyId && secretAccessKey) {
    const client = new S3Client({
      region: process.env.AWS_REGION ?? "auto",
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    const base = (process.env.S3_PUBLIC_URL ?? `${endpoint.replace(/\/$/, "")}/${bucket}`).replace(/\/$/, "");
    return `${base}/${key}`;
  }

  if (process.env.NODE_ENV !== "production") {
    const target = path.join(process.cwd(), "public", "uploads", key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    return `/uploads/${key}`;
  }

  throw new StorageNotConfiguredError();
}

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.S3_BUCKET &&
      process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY,
  );
}
