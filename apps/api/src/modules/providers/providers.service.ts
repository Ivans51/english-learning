import type {
  AiProvider,
  CreateAiProviderInput,
  UpdateAiProviderInput,
} from "@english-learning/shared";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../db";
import { aiProviders } from "../../db/schema";
import { decryptSecret, encryptSecret } from "../../lib/encryption";
import { HttpError } from "../../lib/errors";
import { postProviderCompletion } from "../../lib/provider-request";

export type AiProviderRow = typeof aiProviders.$inferSelect;

/** Config the AI layer needs to actually call the provider (includes the key). */
export interface ActiveProviderConfig {
  id: string;
  updatedAt: Date;
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** Strip trailing slashes so we can safely append `/chat/completions`. */
function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

/** Public shape: the API key is reduced to a boolean, never exposed. */
function toPublic(row: AiProviderRow): AiProvider {
  return {
    id: row.id,
    name: row.name,
    baseUrl: row.baseUrl,
    model: row.model,
    isActive: row.isActive,
    hasApiKey: Boolean(row.apiKey),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listProviders(userId: string): Promise<AiProvider[]> {
  const rows = await getDb()
    .select()
    .from(aiProviders)
    .where(eq(aiProviders.userId, userId))
    .orderBy(asc(aiProviders.createdAt));
  return rows.map(toPublic);
}

/**
 * The active provider for a user, or `null` when they haven't configured one
 * (AI actions then fail with `412 NO_AI_PROVIDER`).
 */
export async function getActiveProviderConfig(
  userId: string,
): Promise<ActiveProviderConfig | null> {
  const [row] = await getDb()
    .select()
    .from(aiProviders)
    .where(and(eq(aiProviders.userId, userId), eq(aiProviders.isActive, true)))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    updatedAt: row.updatedAt,
    baseUrl: normalizeBaseUrl(row.baseUrl),
    apiKey: decryptSecret(row.apiKey),
    model: row.model,
  };
}

export async function createProvider(
  userId: string,
  input: CreateAiProviderInput,
): Promise<AiProvider> {
  const db = getDb();
  const existing = await db
    .select({ id: aiProviders.id })
    .from(aiProviders)
    .where(eq(aiProviders.userId, userId));

  // The first provider a user adds becomes the active one automatically.
  const [created] = await db
    .insert(aiProviders)
    .values({
      userId,
      name: input.name,
      baseUrl: input.baseUrl,
      apiKey: encryptSecret(input.apiKey),
      model: input.model,
      isActive: existing.length === 0,
    })
    .returning();
  return toPublic(created);
}

export async function updateProvider(
  userId: string,
  id: string,
  patch: UpdateAiProviderInput,
): Promise<AiProvider> {
  const db = getDb();
  // Re-encrypt the key only when a new one is provided; omit to keep it.
  const { apiKey, ...rest } = patch;
  const [updated] = await db
    .update(aiProviders)
    .set({
      ...rest,
      ...(apiKey ? { apiKey: encryptSecret(apiKey) } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(aiProviders.id, id), eq(aiProviders.userId, userId)))
    .returning();
  if (!updated) throw new HttpError(404, "NOT_FOUND", "Provider not found");
  return toPublic(updated);
}

export async function deleteProvider(
  userId: string,
  id: string,
): Promise<void> {
  const db = getDb();
  const [removed] = await db
    .delete(aiProviders)
    .where(and(eq(aiProviders.id, id), eq(aiProviders.userId, userId)))
    .returning();
  if (!removed) throw new HttpError(404, "NOT_FOUND", "Provider not found");

  // Keep exactly one active provider: promote another if we removed the active.
  if (removed.isActive) {
    const [next] = await db
      .select({ id: aiProviders.id })
      .from(aiProviders)
      .where(eq(aiProviders.userId, userId))
      .limit(1);
    if (next) {
      await db
        .update(aiProviders)
        .set({ isActive: true })
        .where(eq(aiProviders.id, next.id));
    }
  }
}

export async function activateProvider(
  userId: string,
  id: string,
): Promise<AiProvider> {
  const db = getDb();
  const [found] = await db
    .select({ id: aiProviders.id })
    .from(aiProviders)
    .where(and(eq(aiProviders.id, id), eq(aiProviders.userId, userId)));
  if (!found) throw new HttpError(404, "NOT_FOUND", "Provider not found");

  await db
    .update(aiProviders)
    .set({ isActive: false })
    .where(eq(aiProviders.userId, userId));

  const [updated] = await db
    .update(aiProviders)
    .set({ isActive: true, updatedAt: new Date() })
    .where(eq(aiProviders.id, id))
    .returning();
  return toPublic(updated);
}

/** Verify the saved provider answers an OpenAI-compatible completion request. */
export async function testProvider(userId: string, id: string): Promise<void> {
  const [row] = await getDb()
    .select()
    .from(aiProviders)
    .where(and(eq(aiProviders.id, id), eq(aiProviders.userId, userId)))
    .limit(1);
  if (!row) throw new HttpError(404, "NOT_FOUND", "Provider not found");

  const body = JSON.stringify({
    model: row.model,
    messages: [{ role: "user", content: "Reply with OK." }],
    max_tokens: 5,
    temperature: 0,
  });

  let response: { status: number; text: string };
  try {
    response = await postProviderCompletion(
      normalizeBaseUrl(row.baseUrl),
      decryptSecret(row.apiKey),
      body,
    );
  } catch {
    throw new HttpError(502, "AI_FAILED", "Provider connection failed");
  }

  if (response.status < 200 || response.status >= 300) {
    throw new HttpError(
      502,
      "AI_FAILED",
      `Provider connection failed (${response.status})`,
    );
  }

  try {
    const parsed = JSON.parse(response.text) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    if (
      !Array.isArray(parsed.choices) ||
      typeof parsed.choices[0]?.message?.content !== "string"
    ) {
      throw new Error("missing completion choices");
    }
  } catch {
    throw new HttpError(
      502,
      "AI_FAILED",
      "Provider returned an invalid completion response",
    );
  }
}
