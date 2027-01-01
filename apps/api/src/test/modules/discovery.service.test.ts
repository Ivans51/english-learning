import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createProxyDb,
  type FakeProviderRow,
  isProviderSelect,
  makeProviderRow,
  OTHER_USER_ID,
  type ProxyCall,
  respondProviderSelect,
  TEST_USER_ID,
} from "../helpers/proxy-db";

const hoisted = vi.hoisted(() => {
  return {
    postProviderCompletion: vi.fn(),
    captureException: vi.fn(),
    dbState: { db: null as unknown },
  };
});

vi.mock("../../lib/provider-request", () => ({
  postProviderCompletion: hoisted.postProviderCompletion,
}));

vi.mock("../../lib/sentry", () => ({
  captureException: hoisted.captureException,
}));

vi.mock("../../db", () => ({
  getDb: () => hoisted.dbState.db,
}));

import {
  discoverCards,
  listRecentTermsForType,
  mergeExcludedTerms,
} from "../../modules/discovery/discovery.service";

const USER_ID = TEST_USER_ID;
const defaultProvider = makeProviderRow({
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  userId: USER_ID,
  baseUrl: "https://provider.example/v1",
  apiKey: "secret-key",
  model: "custom-model",
});

const validDraft = {
  cards: Array.from({ length: 5 }, (_, index) => ({
    term: `term ${index + 1}`,
    translation: `término ${index + 1}`,
    context: {
      sentence: `This is term ${index + 1} in context.`,
      translation: `Esto es término ${index + 1} en contexto.`,
      targetSurface: `term ${index + 1}`,
    },
    metadata: { partOfSpeech: "noun" },
    hint: `Pista ${index + 1}`,
  })),
};

function phrasalDraft() {
  return {
    cards: Array.from({ length: 5 }, (_, index) => ({
      term: `give ${index + 1}`,
      translation: `rendirse ${index + 1}`,
      context: {
        sentence: `They had to give ${index + 1} on time.`,
        translation: `Tuvieron que rendirse ${index + 1} a tiempo.`,
        targetSurface: `give ${index + 1}`,
      },
      metadata: { baseVerb: "give" },
    })),
  };
}

function freshVocabDraft(prefix = "fresh") {
  return {
    cards: Array.from({ length: 5 }, (_, index) => ({
      term: `${prefix} ${index + 1}`,
      translation: `nuevo término ${index + 1}`,
      context: {
        sentence: `This is ${prefix} ${index + 1} in context.`,
        translation: `Esto es nuevo término ${index + 1} en contexto.`,
        targetSurface: `${prefix} ${index + 1}`,
      },
      metadata: { partOfSpeech: "noun" },
      hint: `Pista nueva ${index + 1}`,
    })),
  };
}

function duplicateOutput(term: string) {
  const output = structuredClone(validDraft);
  output.cards[0] = { ...output.cards[0], term };
  output.cards[1] = { ...output.cards[0], term: ` ${term.toUpperCase()} ` };
  return output;
}

function usageWrites(calls: ProxyCall[]): ProxyCall[] {
  return calls.filter(
    (call) =>
      call.method === "execute" &&
      call.sql.includes('insert into "ai_usage_logs"'),
  );
}

function providerQueries(calls: ProxyCall[]): ProxyCall[] {
  return calls.filter(isProviderSelect);
}

function contentWrites(calls: ProxyCall[]): ProxyCall[] {
  return calls.filter((call) => {
    if (call.method !== "execute") return false;
    const sql = call.sql.toLowerCase();
    return (
      sql.includes('insert into "learning_items"') ||
      sql.includes('insert into "item_contexts"') ||
      sql.includes('insert into "study_exercises"') ||
      sql.includes('insert into "item_reviews"')
    );
  });
}

function serialized(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
let consoleWarnSpy: ReturnType<typeof vi.spyOn>;
let consoleLogSpy: ReturnType<typeof vi.spyOn>;

function expectNoSecretsLogged(...secrets: string[]) {
  const logged = [
    ...consoleErrorSpy.mock.calls,
    ...consoleWarnSpy.mock.calls,
    ...consoleLogSpy.mock.calls,
    ...hoisted.captureException.mock.calls,
  ]
    .map((args) => args.map(serialized).join(" "))
    .join(" ");
  for (const secret of secrets) {
    expect(logged).not.toContain(secret);
  }
}

function providerResponse(output: unknown, tokens = 100) {
  return {
    status: 200,
    text: JSON.stringify({
      choices: [{ message: { content: JSON.stringify(output) } }],
      usage: { total_tokens: tokens },
    }),
  };
}

function mockProviderSuccess(output: unknown, tokens = 100) {
  hoisted.postProviderCompletion.mockResolvedValueOnce(
    providerResponse(output, tokens),
  );
}

function requestBody(callIndex = 0): {
  model: string;
  response_format: { type: string };
  messages: Array<{ role: string; content: string }>;
} {
  return JSON.parse(
    hoisted.postProviderCompletion.mock.calls[callIndex]?.[2] as string,
  );
}

function installDb(
  recentTerms: string[],
  providers: FakeProviderRow[] = [defaultProvider],
) {
  const proxy = createProxyDb((call) => {
    if (isProviderSelect(call)) return respondProviderSelect(call, providers);
    if (
      call.method === "all" &&
      call.sql.includes('from "learning_items"') &&
      call.sql.includes('"term"')
    ) {
      return recentTerms.map((term) => [term]);
    }
    if (
      call.method === "execute" &&
      call.sql.includes('insert into "ai_usage_logs"')
    ) {
      return [];
    }
    throw new Error(`unexpected query: ${call.sql}`);
  });
  hoisted.dbState.db = proxy.db;
  return proxy;
}

beforeEach(() => {
  hoisted.postProviderCompletion.mockReset();
  hoisted.captureException.mockReset();
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("discovery service", () => {
  it("returns five cards with server-injected requested type and unique UUID ids", async () => {
    mockProviderSuccess(phrasalDraft(), 123);
    const proxy = installDb(["give up", "look after"]);

    const result = await discoverCards(USER_ID, {
      type: "PHRASAL_VERB",
      topic: "office life",
    });

    expect(result.type).toBe("PHRASAL_VERB");
    expect(result.topic).toBe("office life");
    expect(result.cards).toHaveLength(5);
    expect(result.cards.every((card) => card.type === "PHRASAL_VERB")).toBe(
      true,
    );
    const ids = result.cards.map((card) => card.id);
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) {
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    }
    expect(result.cards[0]).toMatchObject({
      term: "give 1",
      translation: "rendirse 1",
      metadata: { baseVerb: "give" },
    });

    const body = requestBody();
    expect(body).toMatchObject({
      model: "custom-model",
      response_format: { type: "json_object" },
      temperature: 0.85,
    });
    const system = body.messages[0]?.content as string;
    const user = body.messages[1]?.content as string;
    expect(system).toContain("PHRASAL_VERB");
    expect(system).toContain("baseVerb");
    expect(system).toContain("exactamente 5 tarjetas");
    expect(system).toContain("variedad");
    expect(system).toContain("portugués");
    expect(system).toContain("trapMeaning");
    expect(user).toContain("PHRASAL_VERB");
    expect(user).toContain("office life");
    expect(user).toContain("- give up");
    expect(user).toContain("- look after");

    const providerQuery = providerQueries(proxy.calls)[0];
    expect(providerQuery?.params).toContain(USER_ID);

    const writes = usageWrites(proxy.calls);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([
      USER_ID,
      "discover",
      "custom-model",
      123,
    ]);
    expect(contentWrites(proxy.calls)).toHaveLength(0);
    expect(hoisted.captureException).not.toHaveBeenCalled();
    expectNoSecretsLogged(
      "office life",
      "This is term",
      "give 1",
      "secret-key",
    );
  });

  it("fails fast with 412 NO_AI_PROVIDER before querying or calling a model", async () => {
    const proxy = installDb([], []);

    await expect(
      discoverCards(USER_ID, { type: "VOCAB", topic: "food" }),
    ).rejects.toMatchObject({
      status: 412,
      code: "NO_AI_PROVIDER",
    });

    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(providerQueries(proxy.calls)).toHaveLength(1);
    expect(providerQueries(proxy.calls)[0]?.params).toContain(USER_ID);
    expect(
      proxy.calls.some((call) => call.sql.includes('from "learning_items"')),
    ).toBe(false);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
  });

  it("never uses another user's active provider", async () => {
    const proxy = installDb(
      [],
      [
        makeProviderRow({
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          userId: USER_ID,
          apiKey: "user-a-secret",
          model: "model-a",
        }),
      ],
    );

    await expect(
      discoverCards(OTHER_USER_ID, { type: "VOCAB", topic: "food" }),
    ).rejects.toMatchObject({
      status: 412,
      code: "NO_AI_PROVIDER",
    });

    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(providerQueries(proxy.calls)[0]?.params).toContain(OTHER_USER_ID);
    expect(providerQueries(proxy.calls)[0]?.params).not.toContain(USER_ID);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
  });

  it("scopes recent terms to the requesting user and type with a limit of 30", async () => {
    const proxy = installDb(["give up", "look after"]);
    const terms = await listRecentTermsForType(USER_ID, "PHRASAL_VERB");

    expect(terms).toEqual(["give up", "look after"]);
    const query = proxy.calls.find((call) =>
      call.sql.includes('from "learning_items"'),
    );
    expect(query?.sql).toContain('"learning_items"."user_id" =');
    expect(query?.sql).toContain('"learning_items"."type" =');
    expect(query?.sql).toContain('"learning_items"."term" is not null');
    expect(query?.sql).toMatch(/order by .*"updated_at" desc/i);
    expect(query?.sql).toContain("limit");
    expect(query?.params).toEqual([USER_ID, "PHRASAL_VERB", 30]);
    expect(query?.params).not.toContain(OTHER_USER_ID);
    expect(query?.params).not.toContain("IDIOM");

    mockProviderSuccess(phrasalDraft(), 20);
    await discoverCards(USER_ID, {
      type: "PHRASAL_VERB",
      topic: "travel",
    });
    const user = requestBody().messages[1]?.content as string;
    expect(user).toContain("give up");
    expect(user).toContain("look after");
    expect(user).not.toContain("OTHER_USER_TERM");
    expect(user).not.toContain("OTHER_TYPE_TERM");
  });

  it("merges saved and requested exclude terms case-insensitively with a cap", () => {
    expect(
      mergeExcludedTerms(
        ["give up", "look after"],
        [" GIVE UP ", "actual", "Actual", "  "],
      ),
    ).toEqual(["give up", "look after", "actual"]);

    const saved = Array.from({ length: 30 }, (_, index) => `saved ${index}`);
    const requested = Array.from(
      { length: 100 },
      (_, index) => `requested ${index}`,
    );
    const merged = mergeExcludedTerms(saved, requested);
    expect(merged).toHaveLength(80);
    expect(new Set(merged.map((term) => term.toLowerCase())).size).toBe(80);
    expect(merged[0]).toBe("saved 0");
    expect(merged.at(-1)).toBe("requested 49");
  });

  it("passes merged saved and requested exclude terms to the prompt", async () => {
    mockProviderSuccess(freshVocabDraft(), 10);
    installDb(["give up", "look after"]);

    await discoverCards(USER_ID, {
      type: "VOCAB",
      topic: "food",
      excludeTerms: ["Give Up", "actual", "ACTUAL"],
    });

    const user = requestBody().messages[1]?.content as string;
    expect(user).toContain("- give up");
    expect(user).toContain("- look after");
    expect(user).toContain("- actual");
    expect(user.match(/^- give up$/gm)).toHaveLength(1);
    expect(user.match(/^- actual$/gm)).toHaveLength(1);
  });

  it("repairs once when a returned card repeats an excluded term", async () => {
    mockProviderSuccess(validDraft, 30);
    mockProviderSuccess(freshVocabDraft(), 20);
    const proxy = installDb([]);

    const result = await discoverCards(USER_ID, {
      type: "VOCAB",
      topic: "food",
      excludeTerms: ["Term 1"],
    });

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expect(result.cards.map((card) => card.term)).toEqual([
      "fresh 1",
      "fresh 2",
      "fresh 3",
      "fresh 4",
      "fresh 5",
    ]);
    const repairMessages = requestBody(1).messages;
    expect(repairMessages.at(-1)?.content).toContain(
      "Excluded or already-seen term",
    );
    const writes = usageWrites(proxy.calls);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([
      USER_ID,
      "discover",
      "custom-model",
      50,
    ]);
  });

  it("fails with 502 AI_FAILED when excluded terms persist after the repair", async () => {
    mockProviderSuccess(validDraft, 10);
    mockProviderSuccess(validDraft, 20);
    const proxy = installDb([]);

    await expect(
      discoverCards(USER_ID, {
        type: "VOCAB",
        topic: "food",
        excludeTerms: ["term 1"],
      }),
    ).rejects.toMatchObject({
      status: 502,
      code: "AI_FAILED",
    });

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(contentWrites(proxy.calls)).toHaveLength(0);
    const issues = serialized(hoisted.captureException.mock.calls[0]?.[1]);
    expect(issues).toContain("Excluded or already-seen term");
  });

  it("repairs a duplicate normalized term once and returns valid cards", async () => {
    const duplicate = duplicateOutput("term 1");
    mockProviderSuccess(duplicate, 30);
    mockProviderSuccess(validDraft, 20);
    const proxy = installDb([]);

    const result = await discoverCards(USER_ID, {
      type: "VOCAB",
      topic: "food",
    });

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expect(result.cards).toHaveLength(5);
    expect(new Set(result.cards.map((card) => card.term)).size).toBe(5);
    const repairMessages = requestBody(1).messages;
    expect(repairMessages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: "assistant" }),
        expect.objectContaining({
          role: "user",
          content: expect.stringContaining("Duplicate normalized term"),
        }),
      ]),
    );
    const writes = usageWrites(proxy.calls);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([
      USER_ID,
      "discover",
      "custom-model",
      50,
    ]);
    expect(contentWrites(proxy.calls)).toHaveLength(0);
  });

  it("repairs invalid metadata for the requested type once", async () => {
    const invalid = phrasalDraft();
    for (const card of invalid.cards) {
      card.metadata = {} as { baseVerb: string };
    }
    mockProviderSuccess(invalid, 10);
    mockProviderSuccess(phrasalDraft(), 15);
    installDb([]);

    const result = await discoverCards(USER_ID, {
      type: "PHRASAL_VERB",
      topic: "work",
    });

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expect(result.cards).toHaveLength(5);
    const repairMessages = requestBody(1).messages;
    expect(repairMessages.at(-1)?.content).toContain(
      "metadata.baseVerb is required for PHRASAL_VERB",
    );
  });

  it("repairs invalid JSON once without leaking raw model or user text", async () => {
    hoisted.postProviderCompletion
      .mockResolvedValueOnce({
        status: 200,
        text: JSON.stringify({
          choices: [{ message: { content: '{"leak":"MODEL_RAW_SECRET"' } }],
          usage: { total_tokens: 12 },
        }),
      })
      .mockResolvedValueOnce(providerResponse(validDraft, 18));
    installDb([]);

    const result = await discoverCards(USER_ID, {
      type: "VOCAB",
      topic: "USER_TOPIC_SECRET",
    });

    expect(result.cards).toHaveLength(5);
    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expectNoSecretsLogged("USER_TOPIC_SECRET", "MODEL_RAW_SECRET");
  });

  it("fails with clean 502 AI_FAILED after exhausting one repair without usage or content writes", async () => {
    const duplicate = duplicateOutput("MODEL_RAW_SECRET");
    mockProviderSuccess(duplicate, 10);
    mockProviderSuccess(duplicate, 20);
    const proxy = installDb([]);

    await expect(
      discoverCards(USER_ID, {
        type: "VOCAB",
        topic: "TOPIC_RAW_SECRET",
      }),
    ).rejects.toMatchObject({
      status: 502,
      code: "AI_FAILED",
    });

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(contentWrites(proxy.calls)).toHaveLength(0);
    expect(hoisted.captureException).toHaveBeenCalled();
    const issues = hoisted.captureException.mock.calls[0]?.[1];
    expect(serialized(issues)).toContain("Duplicate normalized term");
    const issueText = serialized(issues);
    expect(issueText).not.toContain("MODEL_RAW_SECRET");
    expect(issueText).not.toContain("TOPIC_RAW_SECRET");
    expectNoSecretsLogged("TOPIC_RAW_SECRET", "MODEL_RAW_SECRET");
  });
});
