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
import { aiProviders, aiUsageLogs, users, words } from "./db/schema";
import { HttpError } from "./lib/errors";
import {
  activateProvider,
  createProvider,
  deleteProvider,
  getActiveProviderConfig,
  listProviders,
  updateProvider,
} from "./modules/providers/providers.service";
import {
  deleteTopic,
  getTopicBySlug,
  listTopics,
} from "./modules/topics/topics.service";
import {
  getOrCreateByClerkId,
  toPublicUser,
  updateProfile,
} from "./modules/users/users.service";
import {
  explainWord,
  listWords,
  registerWord,
  updateWord,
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

  // 2b. providers: create, list (key hidden), activate, update, delete
  if (process.env.AI_PROVIDER_ENCRYPTION_KEY) {
    const first = await createProvider(user.id, {
      name: "Test provider",
      baseUrl: "https://example.com/v1",
      apiKey: "sk-test",
      model: "test-model",
    });
    check(
      "first provider is active and hides the key",
      first.isActive && first.hasApiKey,
    );
    const [storedRow] = await db
      .select({ apiKey: aiProviders.apiKey })
      .from(aiProviders)
      .where(eq(aiProviders.id, first.id));
    check(
      "api key is encrypted at rest (not plaintext)",
      storedRow.apiKey !== "sk-test" && storedRow.apiKey.startsWith("v1:"),
    );
    const activeConfig = await getActiveProviderConfig(user.id);
    check(
      "active provider config decrypts the key server-side",
      activeConfig?.apiKey === "sk-test" &&
        activeConfig?.model === "test-model" &&
        activeConfig?.baseUrl === "https://example.com/v1",
    );
    const second = await createProvider(user.id, {
      name: "Second provider",
      baseUrl: "https://example.org/v1",
      apiKey: "sk-2",
      model: "model-2",
    });
    check("second provider is not auto-activated", second.isActive === false);
    const activated = await activateProvider(user.id, second.id);
    check("activate switches the active provider", activated.isActive);
    const updatedProvider = await updateProvider(user.id, second.id, {
      model: "model-2-new",
    });
    check("updateProvider persists", updatedProvider.model === "model-2-new");
    await deleteProvider(user.id, first.id);
    const remaining = await listProviders(user.id);
    check(
      "deleteProvider removes only the target",
      remaining.length === 1 && remaining[0].id === second.id,
    );
    // Leave nothing behind: an active test provider would hijack the AI calls
    // of the checks below (and of a later run if this one crashes).
    await deleteProvider(user.id, second.id);
  } else {
    await expectError(
      "provider create without an encryption key -> 503 ENCRYPTION_NOT_CONFIGURED",
      "ENCRYPTION_NOT_CONFIGURED",
      () =>
        createProvider(user.id, {
          name: "Test provider",
          baseUrl: "https://example.com/v1",
          apiKey: "sk-test",
          model: "test-model",
        }),
    );
  }

  // 3. list: global words visible, seeded categories attached
  const all = await listWords(user, {});
  check(
    "seeded global words are visible",
    all.words.length >= 11,
    all.words.length,
  );
  check(
    "category is joined onto words",
    all.words.some((w) => w.category?.slug === "phrasal-verbs"),
  );

  const filtered = await listWords(user, { category: "animals" });
  check(
    "category filter works",
    filtered.words.length > 0 &&
      filtered.words.every((w) => w.category?.slug === "animals"),
  );
  check(
    "search narrows the list",
    (await listWords(user, { q: "give" })).words.length >= 1,
  );
  check(
    "unknown category returns empty",
    (await listWords(user, { category: "nope" })).words.length === 0,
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

  // 4b. edit: owner-only update, duplicate guard, omitted fields preserved
  const edited = await updateWord(user, mine.id, {
    term: "Smoketest edited",
    translation: "prueba editada",
    phonetic: "/smok/",
    categoryId: null,
  });
  check(
    "updateWord persists the edited fields",
    edited.id === mine.id &&
      edited.term === "smoketest edited" &&
      edited.translation === "prueba editada" &&
      edited.phonetic === "/smok/",
  );
  const partialEdit = await updateWord(user, mine.id, {
    term: "Smoketest edited",
    translation: "solo traducción",
  });
  check(
    "omitted edit fields keep their value",
    partialEdit.phonetic === "/smok/",
  );
  await registerWord(user, { term: "Other word" });
  await expectError("editing into an existing term -> 409", "WORD_EXISTS", () =>
    updateWord(user, mine.id, { term: "other word" }),
  );
  const officialWord = all.words.find((w) => w.userId === null);
  if (officialWord) {
    await expectError("editing an official word -> 404", "NOT_FOUND", () =>
      updateWord(user, officialWord.id, { term: "nope" }),
    );
  }

  // 5. cache-first explanation
  const seededExplanations = await listWords(user, {
    scope: "official",
    category: "phrasal-verbs",
    q: "give up",
  });
  const explained = seededExplanations.words.find((w) => w.aiExplanation);
  check("seed already has an explained word", Boolean(explained));
  // biome-ignore lint/style/noNonNullAssertion: explained is guaranteed by the preceding check
  const cached = await explainWord(user, explained!.id);
  check(
    "cached explanation is returned as-is",
    Boolean(cached.aiExplanation?.definition),
  );
  const uncached = all.words.find((w) => !w.aiExplanation);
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
  const topics = await listTopics(user);
  // >= 3: the seed ships three; students may legitimately have added more.
  check("topic list has seeded topics", topics.length >= 3, topics.length);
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
  // Deleting is owner-only: official topics and other students' topics are a 404.
  await expectError("deleting an official topic -> 404", "NOT_FOUND", () =>
    deleteTopic(user, "has-vs-have"),
  );
  await expectError("deleting an unknown topic -> 404", "NOT_FOUND", () =>
    deleteTopic(user, "does-not-exist"),
  );

  // 7. cleanup
  await db.delete(words).where(eq(words.userId, user.id));
  await db.delete(aiUsageLogs).where(eq(aiUsageLogs.userId, user.id));
  await db.delete(users).where(eq(users.clerkId, CLERK_ID));
  if (stranger) {
    await db.delete(words).where(eq(words.userId, stranger.id));
    await db.delete(aiUsageLogs).where(eq(aiUsageLogs.userId, stranger.id));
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
