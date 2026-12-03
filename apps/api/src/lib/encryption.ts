import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { env } from "../config/env";
import { HttpError } from "./errors";

/**
 * Symmetric encryption for secrets stored at rest (e.g. user AI provider keys).
 *
 * AES-256-GCM, key derived from `AI_PROVIDER_ENCRYPTION_KEY`. The stored value
 * is `v1:<iv>:<tag>:<ciphertext>` (all base64). A value without the `v1:`
 * prefix is treated as legacy plaintext (written before encryption existed) and
 * returned unchanged, so existing rows keep working until they are re-saved.
 */

const ALGORITHM = "aes-256-gcm";
const PREFIX = "v1";
const IV_BYTES = 12;

const notConfiguredError = () =>
  new HttpError(
    503,
    "ENCRYPTION_NOT_CONFIGURED",
    "AI_PROVIDER_ENCRYPTION_KEY not configured",
  );

let cachedKey: Buffer | null = null;

/** 32-byte key from the env var: hex, base64, or any passphrase (sha256). */
function getKey(): Buffer {
  if (cachedKey) return cachedKey;

  const raw = env.AI_PROVIDER_ENCRYPTION_KEY;
  if (!raw) throw notConfiguredError();

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    const fromBase64 = Buffer.from(raw, "base64");
    key =
      fromBase64.length === 32
        ? fromBase64
        : createHash("sha256").update(raw).digest();
  }

  if (key.length !== 32) {
    throw new HttpError(
      500,
      "ENCRYPTION_KEY_INVALID",
      "AI_PROVIDER_ENCRYPTION_KEY must decode to 32 bytes",
    );
  }

  cachedKey = key;
  return key;
}

/** Encrypt a plaintext secret for storage. Throws if no key is configured. */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    PREFIX,
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

/** Decrypt a stored secret. Legacy plaintext (no `v1:` prefix) passes through. */
export function decryptSecret(stored: string): string {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) return stored;

  const [, ivB64, tagB64, dataB64] = parts;
  try {
    const decipher = createDecipheriv(
      ALGORITHM,
      getKey(),
      Buffer.from(ivB64, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    // A v1 payload that fails to decrypt means the key changed/was lost.
    throw new HttpError(
      500,
      "ENCRYPTION_FAILED",
      "Could not decrypt stored AI provider key",
    );
  }
}
