/**
 * Script-level smoke check for the API service layer — the repo has no test
 * suite, so this is the regression net for `apps/api/src`.
 *
 * It needs a reachable DATABASE_URL and a seeded DB (`pnpm db:seed`), but no
 * Clerk session: it calls the services directly. Creates and then removes its
 * own test user.
 *
 * Run: pnpm smoke
 */
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { users, words } from "./db/schema";
import { HttpError } from "./lib/errors";
import { getTopicBySlug, listTopics } from "./modules/topics/topics.service";
import {
  getOrCreateByClerkId,
  toPublicUser,
  updateProfile,
} from "./modules/users/users.service";
import {
  explainWord,
  listWords,
  registerWord,
} from "./modules/words/words.service";

const CLERK_ID = "smoke_test_user";
let failures = 0;

function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}`, detail ?? "");
  }
}

async function expectError(
  name: string,
  code: string,
  run: () => Promise<unknown>,
) {
  try {
    await run();
    check(name, false, "expected an error, none thrown");
  } catch (err) {
    check(
      name,
      err instanceof HttpError && err.code === code,
      `${(err as Error).name}: ${(err as Error).message}`,
    );
  }
}

async function main() {
  const db = getDb();

  // 1. get-or-create + public shape
  const user = await getOrCreateByClerkId(CLERK_ID);
  const again = await getOrCreateByClerkId(CLERK_ID);
  check("get-or-create is idempotent", user.id === again.id);
  const publicUser = toPublicUser(user);
  check(
    "public user keeps the profile contract",
    publicUser.clerkUserId === CLERK_ID &&
      typeof publicUser.streak === "number",
  );

  // 2. PATCH equivalent
  const updated = await updateProfile(CLERK_ID, {
    englishLevel: "B2",
    dailyGoalWords: 25,
  });
  check(
    "updateProfile persists",
    updated.englishLevel === "B2" && updated.dailyGoalWords === 25,
  );

  // 3. list: global words visible, seeded categories attached
  const all = await listWords(user, {});
  check("seeded global words are visible", all.length >= 11, all.length);
  check(
    "category is joined onto words",
    all.some((w) => w.category?.slug === "phrasal-verbs"),
  );

  const filtered = await listWords(user, { category: "business" });
  check(
    "category filter works",
    filtered.length > 0 &&
      filtered.every((w) => w.category?.slug === "business"),
  );
  check(
    "search narrows the list",
    (await listWords(user, { q: "give" })).length >= 1,
  );
  check(
    "unknown category returns empty",
    (await listWords(user, { category: "nope" })).length === 0,
  );

  // 4. register + duplicate
  const mine = await registerWord(user, {
    term: "Smoketest",
    translation: "prueba",
  });
  check(
    "registerWord assigns the word to the caller",
    mine.userId === user.id && mine.category === null,
  );
  await expectError("duplicate word is rejected", "WORD_EXISTS", () =>
    registerWord(user, { term: "smoketest" }),
  );

  // 5. cache-first explanation
  const explained = all.find((w) => w.aiExplanation);
  check("seed already has an explained word", Boolean(explained));
  // biome-ignore lint/style/noNonNullAssertion: explained is guaranteed by the preceding check
  const cached = await explainWord(user, explained!.id);
  check(
    "cached explanation is returned as-is",
    Boolean(cached.aiExplanation?.definition),
  );
  const uncached = all.find((w) => !w.aiExplanation);
  if (process.env.MISTRAL_API_KEY) {
    check("uncached word generates when the key is set", Boolean(uncached));
    if (uncached) {
      const generated = await explainWord(user, uncached.id);
      check(
        "generated explanation persisted",
        Boolean(generated.aiExplanation?.definition),
      );
    }
  } else {
    await expectError(
      "no Mistral key -> 503 AI_NOT_CONFIGURED",
      "AI_NOT_CONFIGURED",
      // biome-ignore lint/style/noNonNullAssertion: uncached is guaranteed by the preceding check
      () => explainWord(user, uncached!.id),
    );
  }
  const stranger = await getOrCreateByClerkId("smoke_stranger");
  await expectError("someone else's word is a 404", "NOT_FOUND", async () => {
    const theirs = await registerWord(stranger, { term: "Private word" });
    return explainWord(user, theirs.id);
  });

  // 6. topics: cached one works offline, uncached one needs Mistral
  const topics = await listTopics();
  check("topic list has seeded topics", topics.length === 3);
  const cachedTopic = await getTopicBySlug(user, "has-vs-have");
  check(
    "cached topic serves from Neon",
    Boolean(cachedTopic.contentAi?.rules.length),
  );
  if (process.env.MISTRAL_API_KEY) {
    const generatedTopic = await getTopicBySlug(
      user,
      "present-perfect-vs-past-simple",
    );
    check(
      "uncached topic generates when the key is set",
      Boolean(generatedTopic.contentAi?.rules.length),
    );
  } else {
    await expectError(
      "uncached topic -> 503 AI_NOT_CONFIGURED",
      "AI_NOT_CONFIGURED",
      () => getTopicBySlug(user, "present-perfect-vs-past-simple"),
    );
  }
  await expectError("unknown topic slug -> 404", "NOT_FOUND", () =>
    getTopicBySlug(user, "does-not-exist"),
  );

  // 7. cleanup
  await db.delete(words).where(eq(words.userId, user.id));
  await db.delete(users).where(eq(users.clerkId, CLERK_ID));
  if (stranger) {
    await db.delete(words).where(eq(words.userId, stranger.id));
    await db.delete(users).where(eq(users.clerkId, "smoke_stranger"));
  }
  const gone = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkId, CLERK_ID));
  check("cleanup removed the test user", gone.length === 0);

  console.log(
    failures === 0
      ? "\nAll smoke checks passed."
      : `\n${failures} check(s) FAILED.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

void (async () => {
  try {
    await main();
  } catch (err) {
    console.error("smoke crashed:", err);
    process.exit(1);
  }
})();
