import type { Level, Topic } from "@english-learning/shared";
import { levelSchema } from "@english-learning/shared";
import { asc, eq } from "drizzle-orm";
import { getDb } from "../../db";
import { topics } from "../../db/schema";
import { HttpError } from "../../lib/errors";
import { generateTopicExplanation } from "../ai/ai.service";
import type { UserRow } from "../users/users.service";

type TopicRow = typeof topics.$inferSelect;

const toLevel = (value: string): Level =>
  levelSchema.safeParse(value).success ? (value as Level) : "A1";

function toPublicTopic(row: TopicRow): Topic {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    level: toLevel(row.level),
    summary: row.summary,
    contentAi: row.contentAi ?? null,
    createdByUserId: row.createdByUserId,
  };
}

/** Titles only — generation happens when a topic is opened. */
export async function listTopics(): Promise<Topic[]> {
  const rows = await getDb().select().from(topics).orderBy(asc(topics.title));
  return rows.map(toPublicTopic);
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
  if (topic.contentAi) return toPublicTopic(topic);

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

  return toPublicTopic({ ...topic, contentAi: content });
}
