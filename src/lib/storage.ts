import fs from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      "Object storage is not configured. Set S3_BUCKET, AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY. Uploads fall back to Postgres; they are not written to the Vercel filesystem.",
    );
    this.name = "StorageNotConfiguredError";
  }
}

/**
 * Stores a private S3 copy. The uploads row is still the access-control
 * record and the authenticated route is the only URL the app returns. In
 * local development the unreachable fallback writes to public/uploads.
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
        ACL: "private",
        CacheControl: "private, max-age=0, no-store",
      }),
    );
    return key;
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
