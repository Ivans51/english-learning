import type {
  GenerateTopicInput,
  Level,
  Topic,
} from "@english-learning/shared";
import { levelSchema } from "@english-learning/shared";
import { asc, eq } from "drizzle-orm";
import { getDb } from "../../db";
import { topics } from "../../db/schema";
import { HttpError } from "../../lib/errors";
import { generateTopicDraft, generateTopicExplanation } from "../ai/ai.service";
import type { UserRow } from "../users/users.service";

type TopicRow = typeof topics.$inferSelect;

const toLevel = (value: string): Level =>
  levelSchema.safeParse(value).success ? (value as Level) : "A1";

function toPublicTopic(row: TopicRow, user: UserRow): Topic {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    level: toLevel(row.level),
    summary: row.summary,
    contentAi: row.contentAi ?? null,
    createdByUserId: row.createdByUserId,
    canDelete: row.createdByUserId === user.id,
  };
}

/** Titles only — generation happens when a topic is opened. */
export async function listTopics(user: UserRow): Promise<Topic[]> {
  const rows = await getDb().select().from(topics).orderBy(asc(topics.title));
  return rows.map((row) => toPublicTopic(row, user));
}

/** "Present Perfect vs Past Simple" → "present-perfect-vs-past-simple". */
function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || `topic-${Date.now().toString(36)}`;
}

/**
 * POST /topics/generate — the student types the title (never invented by the
 * model); Mistral drafts the summary + level and the row is stored as the
 * student's own. `contentAi` stays null: the explanation is still generated
 * lazily on the first open.
 */
export async function createTopicWithAi(
  user: UserRow,
  input: GenerateTopicInput,
): Promise<Topic> {
  const db = getDb();
  const existing = await db.select({ slug: topics.slug }).from(topics);
  const taken = new Set(existing.map((row) => row.slug));
  const slug = slugify(input.title);

  // Same topic (same URL) is already in the list — nothing to generate.
  if (taken.has(slug)) {
    throw new HttpError(409, "TOPIC_EXISTS", "This topic already exists");
  }

  const draft = await generateTopicDraft({
    userId: user.id,
    title: input.title,
    userLevel: toLevel(user.englishLevel),
  });

  // `onConflictDoNothing` covers the rare race where another request claimed
  // the same slug between the read above and this insert.
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate =
      attempt === 0 ? slug : `${slug}-${Date.now().toString(36)}`;
    const [created] = await db
      .insert(topics)
      .values({
        slug: candidate,
        title: input.title,
        level: draft.level,
        summary: draft.summary,
        createdByUserId: user.id,
      })
      .onConflictDoNothing({ target: topics.slug })
      .returning();
    if (created) return toPublicTopic(created, user);
  }

  throw new HttpError(500, "INTERNAL", "Topic could not be created");
}

/**
 * DELETE /topics/:slug — only the student who created a topic may delete it.
 * Official topics (`createdByUserId` null) and other students' topics answer
 * 404, so their existence is never confirmed to a stranger.
 */
export async function deleteTopic(
  user: UserRow,
  slug: string,
): Promise<{ success: boolean }> {
  const db = getDb();
  const [topic] = await db.select().from(topics).where(eq(topics.slug, slug));
  if (!topic || topic.createdByUserId !== user.id) {
    throw new HttpError(404, "NOT_FOUND", "Topic not found");
  }
  await db.delete(topics).where(eq(topics.id, topic.id));
  return { success: true };
}

/**
 * Cache-first read (the flow the issue describes):
 * 1. Neon → 2. `content_ai` set → return it, 3. null → generate with Mistral,
 * validate with Zod, save, return. Failures are never written, so the next
 * request simply tries again.
 */
export async function getTopicBySlug(
  user: UserRow,
  slug: string,
): Promise<Topic> {
  const db = getDb();
  const [topic] = await db.select().from(topics).where(eq(topics.slug, slug));
  if (!topic) throw new HttpError(404, "NOT_FOUND", "Topic not found");
  if (topic.contentAi) return toPublicTopic(topic, user);

  const content = await generateTopicExplanation({
    userId: user.id,
    title: topic.title,
    topicLevel: toLevel(topic.level),
    userLevel: toLevel(user.englishLevel),
  });

  await db
    .update(topics)
    .set({ contentAi: content })
    .where(eq(topics.id, topic.id));

  return toPublicTopic({ ...topic, contentAi: content }, user);
}
