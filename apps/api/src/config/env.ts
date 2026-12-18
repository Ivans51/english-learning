import "dotenv/config";
import { z } from "zod";

/**
 * Single source of truth for environment configuration.
 *
 * Secrets are optional in development/test so the API boots with zero config
 * (`pnpm dev`, `/api/health`, the Vitest suite). In production (Vercel / when
 * `NODE_ENV=production`) the deployment-critical secrets are required: a
 * missing key fails at boot with a readable message instead of surfacing as a
 * weird error to students.
 */

/** Unset and blank (`FOO=`) both mean "not configured". */
const optionalString = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const requiredInProduction = z.string().trim().min(1);

const isProduction =
  process.env.NODE_ENV === "production" || process.env.VERCEL === "1";

const secretSchema = isProduction ? requiredInProduction : optionalString;

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: optionalString.transform(
    (value) => value ?? "http://localhost:5173",
  ),

  // Neon
  DATABASE_URL: secretSchema,

  // Clerk
  CLERK_PUBLISHABLE_KEY: optionalString,
  CLERK_SECRET_KEY: secretSchema,

  // Mistral (AI explanations)
  MISTRAL_API_KEY: secretSchema,
  /**
   * Encrypts user AI provider API keys at rest (AES-256-GCM). Accepts a 64-char
   * hex key, a base64 32-byte key, or any passphrase (hashed to 32 bytes).
   * Without it, provider keys cannot be saved (503 ENCRYPTION_NOT_CONFIGURED).
   */
  AI_PROVIDER_ENCRYPTION_KEY: optionalString,
  /** Comma-separated HTTP(S) origins with literal private IP addresses. */
  AI_PROVIDER_PRIVATE_ORIGINS: optionalString,
  /** Reply cap per chat turn — keeps turns short and cheap. */
  AI_CHAT_MAX_TOKENS: z.coerce.number().int().positive().default(250),
  /** How many recent turns are sent to Mistral (never the whole history). */
  AI_CHAT_HISTORY: z.coerce.number().int().positive().default(6),

  // Cloudflare Workers AI (TTS via Deepgram Aura 2, STT via Whisper)
  CLOUDFLARE_ACCOUNT_ID: optionalString,
  CLOUDFLARE_API_TOKEN: optionalString,

  // Sentry (optional error tracking)
  SENTRY_DSN: optionalString,
  SENTRY_ENVIRONMENT: optionalString,
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),

  // Neon Object Storage (media)
  NEON_OBJECT_STORAGE_BUCKET: optionalString,
  NEON_OBJECT_STORAGE_ACCESS_KEY_ID: optionalString,
  NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY: optionalString,
  NEON_OBJECT_STORAGE_ENDPOINT: optionalString,

  // Rate limiting (per-IP fixed window)
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(0).default(60),
  /** Stricter per-minute cap applied only to AI-generating routes. */
  AI_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().min(0).default(10),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (parsed.success) return parsed.data;

  const issues = parsed.error.issues
    .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env: Env = loadEnv();

export const isDbConfigured = () => Boolean(env.DATABASE_URL);
export const isClerkConfigured = () => Boolean(env.CLERK_SECRET_KEY);
export const isMistralConfigured = () => Boolean(env.MISTRAL_API_KEY);
export const isCloudflareConfigured = () =>
  Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
export const isProductionEnv = () => isProduction;
