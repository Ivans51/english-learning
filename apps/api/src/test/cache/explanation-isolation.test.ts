import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import {
  aiProviders,
  aiUsageLogs,
  topics,
  users,
  userWordProgress,
  words,
} from "../../db/schema";
import type { CompleteJsonInput } from "../../lib/mistral";
import {
  getTopicBySlug,
  listTopics,
} from "../../modules/topics/topics.service";
import { setStudyStatus } from "../../modules/study/study.service";
import { explainWord, listWords } from "../../modules/words/words.service";

const wordContent = (definition: string) => ({
  definition,
  partOfSpeech: "verb",
  examples: [],
  usageNotes: [],
  commonMistakes: [],
});

const topicContent = (summary: string) => ({
  summary,
  rules: [],
  examples: [],
  commonMistakes: [],
});

vi.mock("../../lib/mistral", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/mistral")>()),
  completeJson: <T>({ user, provider, schema }: CompleteJsonInput<T>) => {
    const label = provider ? "Personal explanation" : "Server explanation";
    const content = user.startsWith("Tema:")
      ? topicContent(label)
      : wordContent(label);
    return Promise.resolve({ data: schema.parse(content) });
  },
}));

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb("explanation cache isolation", () => {
  it("keeps personal results private and only shares server results", async () => {
    const db = getDb();
    const fixture = randomUUID();
    const [owner, other, reader] = await db
      .insert(users)
      .values(
        ["owner", "other", "reader"].map((role) => ({
          clerkId: `test_explanation_${fixture}_${role}`,
        })),
      )
      .returning();
    const userIds = [owner.id, other.id, reader.id];
    const slug = `topic-${fixture}`;
    const term = `word-${fixture}`;
    try {
      await db.insert(aiProviders).values({
        userId: owner.id,
        name: "Local fixture",
        baseUrl: "https://example.invalid/v1",
        apiKey: "synthetic",
        model: "fixture",
        isActive: true,
      });
      const [officialWord] = await db
        .insert(words)
        .values({
          term,
          aiExplanation: wordContent("Legacy explanation"),
        })
        .returning();
      // Student-created topics are also visible to all signed-in readers.
      await db.insert(topics).values({
        slug,
        title: "Fixture topic",
        createdByUserId: owner.id,
        contentAi: topicContent("Legacy explanation"),
      });

      const listedWord = async (user: typeof owner) =>
        (await listWords(user, { q: term })).words[0]?.aiExplanation;
      const listedTopic = async (user: typeof owner) =>
        (await listTopics(user)).find((topic) => topic.slug === slug)
          ?.contentAi;

      expect(await listedWord(other)).toBeNull();
      expect(await listedTopic(other)).toBeNull();
      expect(
        (await explainWord(owner, officialWord.id)).aiExplanation?.definition,
      ).toBe("Personal explanation");
      expect((await getTopicBySlug(owner, slug)).contentAi?.summary).toBe(
        "Personal explanation",
      );

      expect((await listedWord(owner))?.definition).toBe(
        "Personal explanation",
      );
      expect((await listedTopic(owner))?.summary).toBe("Personal explanation");
      expect(await listedWord(other)).toBeNull();
      expect(await listedTopic(other)).toBeNull();

      expect(
        (await explainWord(other, officialWord.id)).aiExplanation?.definition,
      ).toBe("Server explanation");
      expect((await getTopicBySlug(other, slug)).contentAi?.summary).toBe(
        "Server explanation",
      );
      expect((await listedWord(reader))?.definition).toBe("Server explanation");
      expect((await listedTopic(reader))?.summary).toBe("Server explanation");

      expect(
        (
          await setStudyStatus(owner, officialWord.id, {
            status: "mastered",
          })
        ).aiExplanation?.definition,
      ).toBe("Personal explanation");
      expect(
        (
          await setStudyStatus(other, officialWord.id, {
            status: "learning",
          })
        ).aiExplanation?.definition,
      ).toBe("Server explanation");

      await db.delete(aiProviders).where(eq(aiProviders.userId, owner.id));
      expect(
        (await explainWord(owner, officialWord.id)).aiExplanation?.definition,
      ).toBe("Personal explanation");
      expect((await getTopicBySlug(owner, slug)).contentAi?.summary).toBe(
        "Personal explanation",
      );
    } finally {
      await db
        .delete(userWordProgress)
        .where(inArray(userWordProgress.userId, userIds));
      await db.delete(topics).where(eq(topics.slug, slug));
      await db.delete(words).where(eq(words.term, term));
      await db.delete(aiUsageLogs).where(inArray(aiUsageLogs.userId, userIds));
      await db.delete(users).where(inArray(users.id, userIds));
    }
  }, 20_000);
});
