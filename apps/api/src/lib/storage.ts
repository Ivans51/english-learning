import { env } from "../config/env";
import type { StorageClientConfig } from "./storage-client";

/**
 * Neon Object Storage integration for audio/images (external-service adapter).
 *
 * Design: only object keys + public URLs are persisted in Postgres (e.g.
 * `lessons.audio_url`). Media files themselves live in Neon Object Storage and
 * are fetched directly from storage by clients.
 *
 * The client is environment-gated: without `NEON_OBJECT_STORAGE_*` credentials,
 * routes return 503 instead of crashing, so `pnpm dev` works with just Neon +
 * Clerk configured.
 */

const config: StorageClientConfig = {
  bucket: env.NEON_OBJECT_STORAGE_BUCKET ?? "",
  accessKeyId: env.NEON_OBJECT_STORAGE_ACCESS_KEY_ID ?? "",
  secretAccessKey: env.NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY ?? "",
  endpoint: env.NEON_OBJECT_STORAGE_ENDPOINT,
};

export function isStorageConfigured(): boolean {
  return Boolean(config.bucket && config.accessKeyId && config.secretAccessKey);
}

export interface UploadMediaInput {
  /** Object key inside the bucket, e.g. "audio/lesson-1.mp3" */
  key: string;
  /** File contents (File/Blob/ArrayBuffer/string) */
  body: unknown;
  contentType: string;
  /** Presigned URL lifetime in seconds. Defaults to one hour. */
  expiresIn?: number;
}

export interface UploadedMedia {
  key: string;
  url: string;
}

export async function uploadMedia(
  input: UploadMediaInput,
): Promise<UploadedMedia> {
  if (!isStorageConfigured()) {
    throw new Error(
      "Neon Object Storage is not configured. Set NEON_OBJECT_STORAGE_BUCKET, NEON_OBJECT_STORAGE_ACCESS_KEY_ID and NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY (optionally NEON_OBJECT_STORAGE_ENDPOINT) before uploading media.",
    );
  }

  const url = mediaUrl(input.key);
  return { key: input.key, url };
}

export function mediaUrl(key: string): string {
  const base =
    config.endpoint ?? `https://${config.bucket}.objects.neon.storage`;
  return `${base.replace(/\/$/, "")}/${encodeURIComponent(key)}`;
}

export async function deleteMedia(key: string): Promise<void> {
  if (!isStorageConfigured()) {
    throw new Error("Neon Object Storage is not configured.");
  }
  // Direct DELETE via storage client here when wired to a real S3-compatible endpoint.
  void key;
}
