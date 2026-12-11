import fs from "node:fs/promises";
import path from "node:path";
import {
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";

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

function storageClient(): S3Client {
  return new S3Client({
    region: process.env.AWS_REGION ?? "auto",
    endpoint: process.env.AWS_ENDPOINT_URL_S3,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "",
    },
  });
}

/** Starts a server-side multipart upload. No file bytes are held in memory. */
export async function createMultipart(key: string, contentType: string): Promise<string> {
  if (!isStorageConfigured()) throw new StorageNotConfiguredError();
  const result = await storageClient().send(
    new CreateMultipartUploadCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      ContentType: contentType,
      ACL: "private",
      CacheControl: "private, max-age=0, no-store",
    }),
  );
  if (!result.UploadId) throw new Error("Storage did not return a multipart id.");
  return result.UploadId;
}

/** Sends one part. Returns the ETag that the storage service needs at the end. */
export async function putMultipartPart(key: string, uploadId: string, partNumber: number, body: Buffer): Promise<string> {
  const result = await storageClient().send(
    new UploadPartCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
      Body: body,
    }),
  );
  if (!result.ETag) throw new Error("Storage did not return a part ETag.");
  return result.ETag;
}

/** Completes the upload on the storage side. */
export async function completeMultipart(key: string, uploadId: string, parts: { partNumber: number; etag: string }[]): Promise<void> {
  await storageClient().send(
    new CompleteMultipartUploadCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: parts.map((part) => ({ PartNumber: part.partNumber, ETag: part.etag })),
      },
    }),
  );
}

export async function deleteUploadObject(key: string | null): Promise<void> {
  if (!key || !isStorageConfigured()) return;
  await storageClient().send(
    new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }),
  ).catch(() => undefined);
}

export async function getUploadObject(key: string, range?: string | null) {
  if (!isStorageConfigured()) throw new StorageNotConfiguredError();
  const result = await storageClient().send(
    new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Range: range ?? undefined }),
  );
  return result;
}

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.S3_BUCKET &&
      process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY,
  );
}
