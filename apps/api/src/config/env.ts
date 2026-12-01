import "dotenv/config";
import { z } from "zod";

/**
 * Single source of truth for environment configuration.
 *
 * Every optional secret is *optional* here: the API must boot with no Clerk, no
 * Neon and no Mistral key so `pnpm dev` and `/api/health` work out of the box.
 * Only a malformed value (e.g. `PORT=abc`) fails fast, with a readable message.
 */

/** Unset and blank (`FOO=`) both mean "not configured". */
const optionalString = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: optionalString.transform(
    (value) => value ?? "http://localhost:5173",
  ),

  // Neon
  DATABASE_URL: optionalString,

  // Clerk
  CLERK_PUBLISHABLE_KEY: optionalString,
  CLERK_SECRET_KEY: optionalString,

  // Mistral (AI explanations)
  MISTRAL_API_KEY: optionalString,
  /** Free-tier guard: max new AI generations per user per day. */
  AI_DAILY_LIMIT: z.coerce.number().int().positive().default(10),

  // Sentry (optional error tracking)
  SENTRY_DSN: optionalString,
  SENTRY_ENVIRONMENT: optionalString,
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),

  // Neon Object Storage (media)
  NEON_OBJECT_STORAGE_BUCKET: optionalString,
  NEON_OBJECT_STORAGE_ACCESS_KEY_ID: optionalString,
  NEON_OBJECT_STORAGE_SECRET_ACCESS_KEY: optionalString,
  NEON_OBJECT_STORAGE_ENDPOINT: optionalString,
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
