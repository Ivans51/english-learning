import type { StudyPack } from "@english-learning/shared";
import { expect, it, vi } from "vitest";
import { generateStudyPack } from "../../modules/ai/ai.service";
import {
  type ActiveProviderConfig,
  getActiveProviderConfig,
} from "../../modules/providers/providers.service";
import { getStudyPack } from "../../modules/study/study.service";
import type { UserRow } from "../../modules/users/users.service";

vi.mock("../../modules/words/words.service", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../modules/words/words.service")
  >()),
  findWordWithCategory: async () => ({
    word: { term: "run", translation: "correr", userId: null },
    category: null,
  }),
}));
vi.mock("../../modules/providers/providers.service", () => ({
  getActiveProviderConfig: vi.fn(),
}));
vi.mock("../../modules/ai/ai.service", () => ({
  generateStudyPack: vi.fn(),
}));

const now = new Date("2026-01-01T00:00:00Z");
const learner = (id: string): UserRow => ({
  id,
  clerkId: id,
  displayName: "",
  englishLevel: "A1",
  nativeLanguage: "es",
  dailyGoalWords: 10,
  streak: 0,
  createdAt: now,
  updatedAt: now,
});
const provider: ActiveProviderConfig = {
  id: "provider-1",
  updatedAt: now,
  baseUrl: "https://provider.example/v1",
  apiKey: "test-key",
  model: "test-model",
};
const pack = (sentence: string): StudyPack => ({
  translationPrompt: {
    direction: "en-es",
    sentence,
    referenceAnswer: "Corro todos los días.",
  },
  dictationSentence: sentence,
  speakingSentence: sentence,
});
const resolveProvider = vi.mocked(getActiveProviderConfig);
const generate = vi.mocked(generateStudyPack);

it("keeps catalog word packs and refreshes within the requesting account", async () => {
  const first = learner("first");
  const second = learner("second");
  const request = (user: UserRow, fresh = false) =>
    getStudyPack(user, "catalog-word", "en-es", { fresh });
  resolveProvider.mockImplementation(async (id) =>
    id === first.id ? provider : null,
  );
  generate
    .mockReset()
    .mockResolvedValueOnce(pack("I run every day."))
    .mockResolvedValueOnce(pack("I run in the morning."))
    .mockResolvedValueOnce(pack("I run in the park."));

  expect(await request(first)).toEqual(pack("I run every day."));
  expect(await request(second)).toEqual(pack("I run in the morning."));
  expect(await request(first, true)).toEqual(pack("I run in the park."));
  expect(await request(second)).toEqual(pack("I run in the morning."));
  expect(await request(first)).toEqual(pack("I run in the park."));
  expect(generate).toHaveBeenCalledTimes(3);
});

it("regenerates after provider changes and uses the configuration it checked", async () => {
  const user = learner("third");
  const request = () => getStudyPack(user, "catalog-word", "en-es");
  // A credential rotation can occur within the same timestamp.
  const edited = { ...provider, apiKey: "rotated-test-key" };
  const switched = { ...edited, id: "provider-2" };
  generate.mockReset().mockImplementation(async ({ provider }) => {
    if (!provider) return pack("I run before breakfast.");
    if (provider.id === switched.id) return pack("I run before lunch.");
    return pack(
      provider.apiKey === edited.apiKey
        ? "I run before dinner."
        : "I run before work.",
    );
  });

  resolveProvider.mockResolvedValue(provider);
  expect(await request()).toEqual(pack("I run before work."));
  resolveProvider.mockResolvedValue(edited);
  expect(await request()).toEqual(pack("I run before dinner."));
  resolveProvider.mockResolvedValue(switched);
  expect(await request()).toEqual(pack("I run before lunch."));
  resolveProvider.mockResolvedValue(null);
  expect(await request()).toEqual(pack("I run before breakfast."));
  expect(await request()).toEqual(pack("I run before breakfast."));
  expect(generate).toHaveBeenCalledTimes(4);
});
