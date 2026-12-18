import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { users, words } from "../../db/schema";
import * as aiService from "../../modules/ai/ai.service";
import { explainWord, listWords } from "../../modules/words/words.service";

const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

describeDb("generated official word explanations", () => {
  it("caches per student and never changes the shared catalog row", async () => {
    const db = getDb();
    const term = `test-${randomUUID()}`;
    const [first, second] = await db
      .insert(users)
      .values([{ clerkId: `${term}-first` }, { clerkId: `${term}-second` }])
      .returning();
    const explanation = {
      definition: "A description for the first learner.",
      partOfSpeech: "noun",
      examples: [],
      usageNotes: [],
      commonMistakes: [],
    };
    const otherExplanation = {
      ...explanation,
      definition: "A description for the second learner.",
    };
    const generate = vi
      .spyOn(aiService, "generateWordExplanation")
      .mockResolvedValueOnce({ data: explanation, providerSource: "personal" })
      .mockResolvedValueOnce({
        data: otherExplanation,
        providerSource: "personal",
      });

    try {
      const [word] = await db.insert(words).values({ term }).returning();
      const list = (user: typeof first) =>
        listWords(user, { scope: "official", q: term });

      expect((await explainWord(first, word.id)).aiExplanation).toEqual(
        explanation,
      );
      expect((await explainWord(first, word.id)).aiExplanation).toEqual(
        explanation,
      );
      expect(generate).toHaveBeenCalledTimes(1);
      expect((await list(first)).words[0]?.aiExplanation).toEqual(explanation);
      expect((await list(second)).words[0]?.aiExplanation).toBeNull();
      expect((await explainWord(second, word.id)).aiExplanation).toEqual(
        otherExplanation,
      );
      expect((await list(second)).words[0]?.aiExplanation).toEqual(
        otherExplanation,
      );
      expect((await list(first)).words[0]?.aiExplanation).toEqual(explanation);
      const [shared] = await db
        .select({ explanation: words.aiExplanation })
        .from(words)
        .where(eq(words.id, word.id));
      expect(shared.explanation).toBeNull();
    } finally {
      generate.mockRestore();
      await db.delete(words).where(eq(words.term, term));
      await db.delete(users).where(inArray(users.id, [first.id, second.id]));
    }
  });
});
