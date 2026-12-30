import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import crypto from "crypto";
import type { MediaFolder } from "./config";

let cachedClient: S3Client | null = null;
let cachedEndpoint = "";

export interface R2Status {
  configured: boolean;
  hasAccountId: boolean;
  hasAccessKey: boolean;
  hasSecretKey: boolean;
  hasBucket: boolean;
  hasPublicUrl: boolean;
  bucketName: string | null;
  publicBaseUrl: string | null;
}

export function getR2Status(): R2Status {
  const accountId = (process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucketName = (process.env.R2_BUCKET_NAME || "").trim();
  const publicBaseUrl = (process.env.R2_PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");

  const hasAccountId = /^[a-f0-9]{20,64}$/i.test(accountId) || accountId.length >= 16;
  const hasAccessKey = accessKeyId.length >= 12;
  const hasSecretKey = secretAccessKey.length >= 20;
  const hasBucket = /^[a-z0-9][a-z0-9-]{1,62}$/.test(bucketName);
  const hasPublicUrl = /^https:\/\/[^\s]+$/i.test(publicBaseUrl);

  return {
    configured: hasAccountId && hasAccessKey && hasSecretKey && hasBucket,
    hasAccountId,
    hasAccessKey,
    hasSecretKey,
    hasBucket,
    hasPublicUrl,
    bucketName: hasBucket ? bucketName : null,
    publicBaseUrl: hasPublicUrl ? publicBaseUrl : null,
  };
}

export function isR2Configured(): boolean {
  return getR2Status().configured;
}

function getR2Client(): S3Client {
  const accountId = (process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;

  if (!cachedClient || cachedEndpoint !== endpoint) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    });
    cachedEndpoint = endpoint;
  }
  return cachedClient;
}

export function getMediaRootPrefix(): string {
  const raw = (process.env.R2_ROOT_PREFIX || "panel-app").trim().replace(/^\/+|\/+$/g, "");
  return /^[a-z0-9][a-z0-9_-]{0,48}$/i.test(raw) ? raw : "panel-app";
}

export function buildMediaKey(folder: MediaFolder, ext: string): string {
  const prefix = getMediaRootPrefix();
  const month = new Date().toISOString().slice(0, 7);
  const id = crypto.randomUUID();
  return `${prefix}/${folder}/${month}/${id}.${ext}`;
}

export function resolvePublicMediaUrl(key: string): string {
  const publicBase = (process.env.R2_PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
  if (publicBase && /^https:\/\/[^\s]+$/i.test(publicBase)) {
    return `${publicBase}/${key}`;
  }
  // Safe same-origin fallback proxy route until a custom R2 public domain / r2.dev URL is attached
  return `/api/media/public?key=${encodeURIComponent(key)}`;
}

export async function putR2Object(params: {
  key: string;
  body: Buffer;
  contentType: string;
  disposition: "inline" | "attachment";
  safeOriginalName: string;
}): Promise<void> {
  const bucket = (process.env.R2_BUCKET_NAME || "").trim();
  const client = getR2Client();
  const cleanFilename = params.safeOriginalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "file";

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
      CacheControl: "public, max-age=31536000, immutable",
      ContentDisposition: `${params.disposition}; filename="${cleanFilename}"`,
    })
  );
}

export async function getR2Object(key: string) {
  const bucket = (process.env.R2_BUCKET_NAME || "").trim();
  const client = getR2Client();
  return client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
}

export async function deleteR2Object(key: string): Promise<void> {
  const bucket = (process.env.R2_BUCKET_NAME || "").trim();
  const client = getR2Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
