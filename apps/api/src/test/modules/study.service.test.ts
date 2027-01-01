import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  contextValues,
  createProxyDb,
  type FakeItemRow,
  type FakeProviderRow,
  isProviderSelect,
  itemValues,
  makeContextRow,
  makeItemRow,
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
  answerStudyExercise,
  generateStudyExercise,
  getStudyQueue,
} from "../../modules/study/study.service";

const USER_ID = TEST_USER_ID;
const ITEM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EXERCISE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
let consoleWarnSpy: ReturnType<typeof vi.spyOn>;
let consoleLogSpy: ReturnType<typeof vi.spyOn>;

function serialized(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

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

function providerQueries(calls: ProxyCall[]): ProxyCall[] {
  return calls.filter(isProviderSelect);
}

const defaultProvider = makeProviderRow({
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  userId: USER_ID,
  baseUrl: "https://provider.example/v1",
  apiKey: "secret-key",
  model: "custom-model",
});

function usageWrites(calls: ProxyCall[]): ProxyCall[] {
  return calls.filter(
    (call) =>
      call.method === "execute" &&
      call.sql.toLowerCase().includes('insert into "ai_usage_logs"'),
  );
}

function insertExerciseWrites(calls: ProxyCall[]): ProxyCall[] {
  return calls.filter(
    (call) =>
      call.method === "execute" &&
      call.sql.toLowerCase().includes("insert into study_exercises"),
  );
}

function isStatsQuery(call: ProxyCall): boolean {
  return call.sql.includes("daily_review_limit");
}

function isItemSelect(call: ProxyCall): boolean {
  return (
    call.method === "all" &&
    call.sql.toLowerCase().includes('from "learning_items"')
  );
}

function isContextSelect(call: ProxyCall): boolean {
  return (
    call.method === "all" &&
    call.sql.toLowerCase().includes('from "item_contexts"')
  );
}

function isUsageInsert(call: ProxyCall): boolean {
  return (
    call.method === "execute" &&
    call.sql.toLowerCase().includes('insert into "ai_usage_logs"')
  );
}

function isPendingSelect(call: ProxyCall): boolean {
  const sql = call.sql.toLowerCase();
  return (
    sql.includes("from study_exercises") &&
    sql.includes("status = 'pending'") &&
    sql.includes("expires_at > now()") &&
    sql.includes("limit 1")
  );
}

function isExpireUpdate(call: ProxyCall): boolean {
  const sql = call.sql.toLowerCase();
  return (
    sql.includes("update study_exercises") &&
    sql.includes("set status = 'expired'")
  );
}

function isSupersedeUpdate(call: ProxyCall): boolean {
  const sql = call.sql.toLowerCase();
  return (
    sql.includes("update study_exercises") &&
    sql.includes("set status = 'superseded'")
  );
}

function isInsertExercise(call: ProxyCall): boolean {
  return call.sql.toLowerCase().includes("insert into study_exercises");
}

function isAtomicAnswer(call: ProxyCall): boolean {
  return call.sql.toLowerCase().includes("with transitioned as");
}

const collocationItem = makeItemRow({
  id: ITEM_ID,
  userId: USER_ID,
  term: "make a decision",
  normalizedTerm: "make a decision",
  translation: "tomar una decisión",
  type: "COLLOCATION",
  metadata: { pattern: "make + decision" },
});

const context = makeContextRow({
  userId: USER_ID,
  itemId: ITEM_ID,
  sentence: "We need to make a decision before Friday.",
  translation: "Necesitamos tomar una decisión antes del viernes.",
  targetSurface: "make a decision",
});

const collocationOutput = {
  kind: "cloze" as const,
  prompt: "Choose the best collocation.",
  stem: "We need to ___ before Friday.",
  options: [
    { id: "A" as const, text: "make a decision" },
    { id: "B" as const, text: "do a decision" },
  ],
  correctOptionId: "A" as const,
  explanation: "Se dice make a decision.",
};

function installGenerationDb(
  item: FakeItemRow,
  options: {
    pendingRow?: Record<string, unknown> | null;
    insertedId?: string;
    expiresAt?: string;
    providers?: FakeProviderRow[];
  } = {},
) {
  let pendingConsumed = false;
  const providers = options.providers ?? [defaultProvider];
  const proxy = createProxyDb((call) => {
    if (isItemSelect(call)) return [itemValues(item)];
    if (isProviderSelect(call)) return respondProviderSelect(call, providers);
    if (isExpireUpdate(call)) return [];
    if (isSupersedeUpdate(call)) return [];
    if (isPendingSelect(call)) {
      if (pendingConsumed || !options.pendingRow) return [];
      pendingConsumed = true;
      return [options.pendingRow];
    }
    if (isContextSelect(call)) return [contextValues(context)];
    if (isUsageInsert(call)) return [];
    if (isInsertExercise(call)) {
      return [
        {
          id: options.insertedId ?? EXERCISE_ID,
          expiresAt: options.expiresAt ?? "2027-01-01T00:30:00.000Z",
        },
      ];
    }
    throw new Error(`unexpected query: ${call.sql}`);
  });
  hoisted.dbState.db = proxy.db;
  return proxy;
}

const pendingPrompt = {
  prompt: "Reuse me.",
  stem: "We need to ___ now.",
  options: [
    { id: "A", text: "make a decision" },
    { id: "B", text: "do a decision" },
  ],
};

beforeEach(() => {
  hoisted.postProviderCompletion.mockReset();
  hoisted.captureException.mockReset();
  hoisted.dbState.db = null;
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("study queue service", () => {
  it("returns due items ordered by next_review_at capped by remainingToday", async () => {
    const first = makeItemRow({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      userId: USER_ID,
      nextReviewAt: new Date("2026-12-30T10:00:00.000Z"),
    });
    const second = makeItemRow({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
      userId: USER_ID,
      nextReviewAt: new Date("2026-12-31T09:00:00.000Z"),
    });
    const proxy = createProxyDb((call) => {
      if (isStatsQuery(call)) {
        return [{ dailyLimit: 10, reviewedToday: 2, dueCount: 5 }];
      }
      if (isItemSelect(call)) {
        return [itemValues(first), itemValues(second)];
      }
      if (isContextSelect(call)) {
        return [
          contextValues(
            makeContextRow({ itemId: first.id, sentence: "First context." }),
          ),
          contextValues(
            makeContextRow({ itemId: second.id, sentence: "Second context." }),
          ),
        ];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    const queue = await getStudyQueue(USER_ID);

    expect(queue).toMatchObject({
      dueCount: 5,
      reviewedToday: 2,
      dailyLimit: 10,
      remainingToday: 8,
      reason: null,
    });
    expect(queue.items.map((item) => item.id)).toEqual([first.id, second.id]);
    expect(queue.items[0]?.contexts).toHaveLength(1);
    expect(queue.items[0]?.srs.masteryLevel).toBe(2);

    const stats = proxy.calls.find(isStatsQuery);
    const statsSql = stats?.sql.toLowerCase() ?? "";
    expect(statsSql).toContain("date_trunc('day', now() at time zone 'utc')");
    expect(statsSql).toContain("li.archived_at is null");
    expect(statsSql).toContain("li.next_review_at <= now()");
    expect(statsSql).toContain("from item_reviews ir");
    expect(stats?.params).toEqual([USER_ID]);

    const itemsCall = proxy.calls.find(isItemSelect);
    const itemsSql = itemsCall?.sql.toLowerCase() ?? "";
    expect(itemsSql).toContain('"learning_items"."user_id"');
    expect(itemsSql).toContain('"learning_items"."archived_at" is null');
    expect(itemsSql).toContain('"learning_items"."next_review_at" <= now()');
    expect(itemsSql).toContain(
      'order by "learning_items"."next_review_at" asc',
    );
    expect(itemsCall?.params).toContain(8);
    expect(itemsCall?.params).not.toContain("OTHER_USER");
  });

  it("returns NO_DUE with no item query when nothing is due", async () => {
    const proxy = createProxyDb((call) => {
      if (isStatsQuery(call)) {
        return [{ dailyLimit: 10, reviewedToday: 0, dueCount: 0 }];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    const queue = await getStudyQueue(USER_ID);

    expect(queue).toEqual({
      items: [],
      dueCount: 0,
      reviewedToday: 0,
      dailyLimit: 10,
      remainingToday: 10,
      reason: "NO_DUE",
    });
    expect(proxy.calls.filter(isItemSelect)).toHaveLength(0);
  });

  it("returns DAILY_LIMIT_REACHED when due items remain but the limit is spent", async () => {
    const proxy = createProxyDb((call) => {
      if (isStatsQuery(call)) {
        return [{ dailyLimit: 5, reviewedToday: 7, dueCount: 3 }];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    const queue = await getStudyQueue(USER_ID);

    expect(queue.reason).toBe("DAILY_LIMIT_REACHED");
    expect(queue.remainingToday).toBe(0);
    expect(queue.items).toEqual([]);
    expect(proxy.calls.filter(isItemSelect)).toHaveLength(0);
  });

  it("caps the item query limit at dailyLimit minus reviewedToday", async () => {
    const proxy = createProxyDb((call) => {
      if (isStatsQuery(call)) {
        return [{ dailyLimit: 5, reviewedToday: 1, dueCount: 10 }];
      }
      if (isItemSelect(call)) return [itemValues(collocationItem)];
      if (isContextSelect(call)) return [];
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    const queue = await getStudyQueue(USER_ID);

    expect(queue.remainingToday).toBe(4);
    expect(queue.items).toHaveLength(1);
    const itemsCall = proxy.calls.find(isItemSelect);
    expect(itemsCall?.params).toContain(4);
  });
});

describe("study exercise generation", () => {
  it("reuses a valid pending exercise without calling the AI", async () => {
    const proxy = installGenerationDb(collocationItem, {
      pendingRow: {
        id: EXERCISE_ID,
        itemId: ITEM_ID,
        kind: "cloze",
        format: "collocation_cloze",
        prompt: pendingPrompt,
        expiresAt: new Date("2027-01-01T00:30:00.000Z"),
      },
    });

    const exercise = await generateStudyExercise(USER_ID, ITEM_ID);

    expect(exercise).toEqual({
      id: EXERCISE_ID,
      itemId: ITEM_ID,
      type: "COLLOCATION",
      format: "collocation_cloze",
      kind: "cloze",
      ...pendingPrompt,
      expiresAt: "2027-01-01T00:30:00.000Z",
    });
    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(insertExerciseWrites(proxy.calls)).toHaveLength(0);
    expect(proxy.calls.some(isExpireUpdate)).toBe(true);
  });

  it("fails with 412 NO_AI_PROVIDER when the user has no active provider", async () => {
    const proxy = installGenerationDb(collocationItem, { providers: [] });

    await expect(generateStudyExercise(USER_ID, ITEM_ID)).rejects.toMatchObject(
      {
        status: 412,
        code: "NO_AI_PROVIDER",
      },
    );

    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(providerQueries(proxy.calls)).toHaveLength(1);
    expect(providerQueries(proxy.calls)[0]?.params).toContain(USER_ID);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(insertExerciseWrites(proxy.calls)).toHaveLength(0);
  });

  it("never uses another user's active provider", async () => {
    const proxy = installGenerationDb(collocationItem, {
      providers: [
        makeProviderRow({
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          userId: USER_ID,
          apiKey: "user-a-secret",
          model: "model-a",
        }),
      ],
    });

    await expect(
      generateStudyExercise(OTHER_USER_ID, ITEM_ID),
    ).rejects.toMatchObject({
      status: 412,
      code: "NO_AI_PROVIDER",
    });

    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(providerQueries(proxy.calls)[0]?.params).toContain(OTHER_USER_ID);
    expect(providerQueries(proxy.calls)[0]?.params).not.toContain(USER_ID);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
  });

  it("expires stale pending rows, generates once and stores prompt/answer key separately", async () => {
    const proxy = installGenerationDb(collocationItem);
    mockProviderSuccess(collocationOutput, 77);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T12:00:00.000Z"));
    try {
      const exercise = await generateStudyExercise(USER_ID, ITEM_ID);

      expect(exercise).toEqual({
        id: EXERCISE_ID,
        itemId: ITEM_ID,
        type: "COLLOCATION",
        format: "collocation_cloze",
        kind: "cloze",
        prompt: collocationOutput.prompt,
        stem: collocationOutput.stem,
        options: collocationOutput.options,
        expiresAt: "2027-01-01T00:30:00.000Z",
      });
      expect(exercise).not.toHaveProperty("correctOptionId");
      expect(exercise).not.toHaveProperty("acceptedAnswers");
      expect(exercise).not.toHaveProperty("explanation");
      expect(JSON.stringify(exercise)).not.toContain("Se dice make a decision");

      const expire = proxy.calls.find(isExpireUpdate);
      expect(expire?.sql.toLowerCase()).toContain("status = 'pending'");
      expect(expire?.sql.toLowerCase()).toContain("expires_at <= now()");
      expect(expire?.params).toEqual([USER_ID, ITEM_ID]);

      expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(1);
      const request = requestBody();
      expect(request).toMatchObject({
        model: "custom-model",
        response_format: { type: "json_object" },
        temperature: 0.2,
      });
      const system = request.messages[0]?.content as string;
      const user = request.messages[1]?.content as string;
      expect(system).toContain("COLLOCATION");
      expect(system).toContain("collocation_cloze");
      expect(system).toContain("kind obligatorio: cloze");
      expect(user).toContain("make a decision");
      expect(user).toContain("We need to make a decision before Friday.");

      const insert = proxy.calls.find(isInsertExercise);
      const insertSql = insert?.sql.toLowerCase() ?? "";
      expect(insertSql).toContain("insert into study_exercises");
      expect(insertSql).toContain("prompt");
      expect(insertSql).toContain("answer_key");
      expect(insertSql).toContain("interval '30 minutes'");
      expect(insert?.params.slice(0, 4)).toEqual([
        USER_ID,
        ITEM_ID,
        "cloze",
        "collocation_cloze",
      ]);
      const storedPrompt = JSON.parse(insert?.params[4] as string);
      const storedKey = JSON.parse(insert?.params[5] as string);
      expect(storedPrompt).toEqual({
        prompt: collocationOutput.prompt,
        stem: collocationOutput.stem,
        options: collocationOutput.options,
      });
      expect(storedPrompt).not.toHaveProperty("correctOptionId");
      expect(storedPrompt).not.toHaveProperty("explanation");
      expect(storedKey).toEqual({
        correctOptionId: "A",
        explanation: collocationOutput.explanation,
      });

      const writes = usageWrites(proxy.calls);
      expect(writes).toHaveLength(1);
      expect(writes[0]?.params).toEqual([
        USER_ID,
        "study_exercise",
        "custom-model",
        77,
      ]);
      expect(hoisted.captureException).not.toHaveBeenCalled();
      expectNoSecretsLogged("We need to make a decision before Friday.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("?refresh=1 supersedes active pending exercises before generating", async () => {
    const proxy = installGenerationDb(collocationItem, {
      pendingRow: {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        itemId: ITEM_ID,
        kind: "cloze",
        format: "collocation_cloze",
        prompt: pendingPrompt,
        expiresAt: new Date("2027-01-01T00:30:00.000Z"),
      },
    });
    mockProviderSuccess(collocationOutput, 40);

    const exercise = await generateStudyExercise(USER_ID, ITEM_ID, {
      refresh: true,
    });

    expect(exercise.id).toBe(EXERCISE_ID);
    expect(proxy.calls.some(isSupersedeUpdate)).toBe(true);
    expect(proxy.calls.some(isPendingSelect)).toBe(false);
    const supersede = proxy.calls.find(isSupersedeUpdate);
    expect(supersede?.sql.toLowerCase()).toContain("set status = 'superseded'");
    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(1);
  });

  it("maps every linguistic type to its exercise format and allowed kind", async () => {
    const cases: Array<{
      item: FakeItemRow;
      output: Record<string, unknown>;
      format: string;
      kind: string;
    }> = [
      {
        item: makeItemRow({
          type: "VOCAB",
          metadata: { partOfSpeech: "noun" },
        }),
        output: {
          kind: "multiple_choice",
          prompt: "Recall.",
          stem: "What is a book?",
          options: [
            { id: "A", text: "libro" },
            { id: "B", text: "mesa" },
          ],
          correctOptionId: "A",
          explanation: "Book means libro.",
        },
        format: "contextual_recall",
        kind: "multiple_choice",
      },
      {
        item: makeItemRow({
          type: "PHRASAL_VERB",
          metadata: { baseVerb: "give" },
        }),
        output: {
          kind: "short_answer",
          prompt: "Replace the formal verb.",
          stem: "Replace abandon with a phrasal verb: They had to ___.",
          acceptedAnswers: ["give up"],
          explanation: "Give up means abandon.",
        },
        format: "phrasal_verb_replace",
        kind: "short_answer",
      },
      {
        item: makeItemRow({
          type: "IDIOM",
          metadata: {
            literalMeaning: "break ice",
            figurativeMeaning: "start conversation",
          },
        }),
        output: {
          kind: "multiple_choice",
          prompt: "Choose the meaning.",
          stem: "The joke broke the ice at the meeting.",
          options: [
            { id: "A", text: "started the conversation" },
            { id: "B", text: "broke frozen water" },
          ],
          correctOptionId: "A",
          explanation: "Figurative meaning.",
        },
        format: "idiom_figurative_vs_literal",
        kind: "multiple_choice",
      },
      {
        item: collocationItem,
        output: collocationOutput,
        format: "collocation_cloze",
        kind: "cloze",
      },
      {
        item: makeItemRow({
          type: "SLANG",
          metadata: { register: "informal" },
        }),
        output: {
          kind: "short_answer",
          prompt: "Recall.",
          stem: "What does bogus mean?",
          acceptedAnswers: ["false", "not real"],
          explanation: "Bogus means false.",
        },
        format: "contextual_recall",
        kind: "short_answer",
      },
      {
        item: makeItemRow({
          type: "REDUCTION",
          metadata: { fullForm: "going to" },
        }),
        output: {
          kind: "multiple_choice",
          prompt: "Formal vs casual.",
          stem: "Which is the casual spoken form of 'going to'?",
          options: [
            { id: "A", text: "gonna" },
            { id: "B", text: "going to" },
          ],
          correctOptionId: "A",
          explanation: "Gonna is the reduction.",
        },
        format: "reduction_register_choice",
        kind: "multiple_choice",
      },
      {
        item: makeItemRow({
          type: "CONTRACTION",
          metadata: { fullForm: "do not" },
        }),
        output: {
          kind: "multiple_choice",
          prompt: "Recall.",
          stem: "Which contraction means 'do not'?",
          options: [
            { id: "A", text: "don't" },
            { id: "B", text: "won't" },
          ],
          correctOptionId: "A",
          explanation: "Don't means do not.",
        },
        format: "contextual_recall",
        kind: "multiple_choice",
      },
      {
        item: makeItemRow({
          type: "FALSE_FRIEND",
          metadata: {
            trapMeaning: "library",
            actualMeaning: "bookshop",
          },
        }),
        output: {
          kind: "multiple_choice",
          prompt: "Choose the real meaning.",
          stem: "In English, {{term}} does not mean biblioteca.",
          options: [
            { id: "A", text: "bookshop" },
            { id: "B", text: "library" },
          ],
          correctOptionId: "A",
          explanation: "Library means biblioteca, not bookshop.",
        },
        format: "false_friend_trap",
        kind: "multiple_choice",
      },
      {
        item: makeItemRow({
          type: "TAG_QUESTION",
          metadata: { anchorAuxiliary: "is", polarity: "positive" },
        }),
        output: {
          kind: "multiple_choice",
          prompt: "Choose the tag.",
          stem: "You are tired, ___?",
          options: [
            { id: "A", text: "aren't you" },
            { id: "B", text: "isn't it" },
          ],
          correctOptionId: "A",
          explanation: "Positive statement takes negative tag.",
        },
        format: "contextual_recall",
        kind: "multiple_choice",
      },
      {
        item: makeItemRow({
          type: "COMPOUND_OR_BLEND",
          metadata: { components: ["break", "fast"], formation: "compound" },
        }),
        output: {
          kind: "short_answer",
          prompt: "Recall.",
          stem: "What compound means the first meal of the day?",
          acceptedAnswers: ["breakfast"],
          explanation: "Breakfast is a compound.",
        },
        format: "contextual_recall",
        kind: "short_answer",
      },
    ];

    for (const testCase of cases) {
      hoisted.postProviderCompletion.mockReset();
      const proxy = installGenerationDb(testCase.item);
      mockProviderSuccess(testCase.output, 20);
      const exercise = await generateStudyExercise(USER_ID, ITEM_ID);
      expect(exercise.type).toBe(testCase.item.type);
      expect(exercise.format).toBe(testCase.format);
      expect(exercise.kind).toBe(testCase.kind);
      const insert = proxy.calls.find(isInsertExercise);
      expect(insert?.params.slice(2, 4)).toEqual([
        testCase.kind,
        testCase.format,
      ]);
      expect(usageWrites(proxy.calls)).toHaveLength(1);
    }
  });

  it("repairs a wrong requested kind once and aggregates token usage", async () => {
    const proxy = installGenerationDb(collocationItem);
    mockProviderSuccess(
      {
        kind: "multiple_choice",
        prompt: "Choose.",
        stem: "We need to ___ soon.",
        options: [
          { id: "A", text: "make a decision" },
          { id: "B", text: "do a decision" },
        ],
        correctOptionId: "A",
        explanation: "Wrong kind for a collocation.",
      },
      12,
    );
    mockProviderSuccess(collocationOutput, 18);

    const exercise = await generateStudyExercise(USER_ID, ITEM_ID);

    expect(exercise.kind).toBe("cloze");
    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    const repair = requestBody(1).messages as Array<{
      role: string;
      content: string;
    }>;
    expect(repair.at(-1)?.content).toContain("is not allowed for COLLOCATION");
    const writes = usageWrites(proxy.calls);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([
      USER_ID,
      "study_exercise",
      "custom-model",
      30,
    ]);
  });

  it("fails with 502 AI_FAILED after one repair without usage or content writes and never logs raw text", async () => {
    const proxy = installGenerationDb(collocationItem);
    const secretOutput = {
      kind: "multiple_choice",
      prompt: "MODEL_RAW_SECRET choose.",
      stem: "We need to ___ soon.",
      options: [
        { id: "A", text: "make a decision" },
        { id: "B", text: "do a decision" },
      ],
      correctOptionId: "A",
      explanation: "Wrong kind.",
    };
    mockProviderSuccess(secretOutput, 10);
    mockProviderSuccess(secretOutput, 20);

    await expect(generateStudyExercise(USER_ID, ITEM_ID)).rejects.toMatchObject(
      {
        status: 502,
        code: "AI_FAILED",
      },
    );

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(insertExerciseWrites(proxy.calls)).toHaveLength(0);
    expect(hoisted.captureException).toHaveBeenCalled();
    const issues = serialized(hoisted.captureException.mock.calls[0]?.[1]);
    expect(issues).toContain("is not allowed for COLLOCATION");
    expectNoSecretsLogged("MODEL_RAW_SECRET", "make a decision before Friday");
  });

  it("returns 404 for missing, foreign or archived items without calling the AI", async () => {
    const proxy = createProxyDb((call) => {
      if (isItemSelect(call)) return [];
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    await expect(generateStudyExercise(USER_ID, ITEM_ID)).rejects.toMatchObject(
      { status: 404, code: "NOT_FOUND" },
    );
    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(proxy.calls).toHaveLength(1);

    hoisted.postProviderCompletion.mockReset();
    await expect(
      generateStudyExercise(USER_ID, "not-a-uuid"),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
  });
});

function exerciseRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: EXERCISE_ID,
    userId: USER_ID,
    itemId: ITEM_ID,
    status: "pending",
    kind: "multiple_choice",
    format: "contextual_recall",
    prompt: {
      prompt: "Choose the best option.",
      stem: "The team had to ___ on the launch.",
      options: [
        { id: "A", text: "give up" },
        { id: "B", text: "look after" },
      ],
    },
    answerKey: {
      correctOptionId: "A",
      explanation: "Give up means abandon.",
    },
    result: null,
    expiresAt: new Date("2027-01-01T00:30:00.000Z"),
    isCorrect: null,
    rating: null,
    ...overrides,
  };
}

function answerDb(options: {
  exercise: Record<string, unknown>;
  item?: FakeItemRow;
  atomicRows?: unknown[];
  stats?: { dailyLimit: number; reviewedToday: number; dueCount: number };
  rereadExercise?: Record<string, unknown>;
}) {
  let exerciseSearches = 0;
  const item = options.item ?? makeItemRow({ id: ITEM_ID, userId: USER_ID });
  const proxy = createProxyDb((call) => {
    if (
      call.method === "execute" &&
      call.sql.toLowerCase().includes("from study_exercises") &&
      call.sql.includes('answer_key AS "answerKey"')
    ) {
      exerciseSearches += 1;
      if (exerciseSearches === 1) return [options.exercise];
      if (options.rereadExercise) return [options.rereadExercise];
      return [options.exercise];
    }
    if (isItemSelect(call)) return [itemValues(item)];
    if (isAtomicAnswer(call)) return options.atomicRows ?? [{ id: "review-1" }];
    if (isStatsQuery(call)) {
      return [
        options.stats ?? { dailyLimit: 10, reviewedToday: 1, dueCount: 0 },
      ];
    }
    throw new Error(`unexpected query: ${call.sql}`);
  });
  hoisted.dbState.db = proxy.db;
  return proxy;
}

describe("study answer service", () => {
  it("grades a choice answer and updates SRS in one atomic CTE statement", async () => {
    const item = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      term: "give up",
      normalizedTerm: "give up",
      type: "PHRASAL_VERB",
      masteryLevel: 2,
      intervalDays: 3,
      easeFactor: 2.5,
      lapseCount: 0,
      timesReviewed: 2,
      lastReviewResult: "good",
    });
    const proxy = answerDb({
      exercise: exerciseRecord(),
      item,
      stats: { dailyLimit: 10, reviewedToday: 1, dueCount: 0 },
    });

    const result = await answerStudyExercise(USER_ID, EXERCISE_ID, " a ");

    expect(result).toMatchObject({
      correct: true,
      correctAnswer: "give up",
      explanation: "Give up means abandon.",
      rating: "good",
      reviewedToday: 1,
      dailyLimit: 10,
      dueCount: 0,
    });
    expect(result.srs).toMatchObject({
      masteryLevel: 3,
      intervalDays: 8,
      easeFactor: 2.5,
      lapseCount: 0,
      timesReviewed: 3,
      lastReviewResult: "good",
    });

    const atomic = proxy.calls.find(isAtomicAnswer);
    const sqlText = atomic?.sql.toLowerCase() ?? "";
    expect(sqlText).toContain("with transitioned as");
    expect(sqlText).toContain("update study_exercises");
    expect(sqlText).toContain("status = 'pending'");
    expect(sqlText).toContain("expires_at > now()");
    expect(sqlText).toContain("update learning_items");
    expect(sqlText).toContain("insert into item_reviews");
    expect(sqlText).toContain("exists (select 1 from transitioned)");
    expect(atomic?.params).toContain(USER_ID);
    expect(atomic?.params).toContain(EXERCISE_ID);
    expect(atomic?.params).toContain("good");
    expect(atomic?.params).toContain(true);
    expect(atomic?.params).toContain(ITEM_ID);
    const statsCalls = proxy.calls.filter(isStatsQuery);
    expect(statsCalls).toHaveLength(1);
    expect(proxy.calls.indexOf(statsCalls[0] as ProxyCall)).toBeGreaterThan(
      proxy.calls.indexOf(atomic as ProxyCall),
    );
  });

  it("marks a wrong choice as again and schedules a short retry", async () => {
    const item = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      masteryLevel: 2,
      intervalDays: 3,
      easeFactor: 2.5,
      lapseCount: 0,
    });
    const proxy = answerDb({
      exercise: exerciseRecord(),
      item,
      stats: { dailyLimit: 10, reviewedToday: 1, dueCount: 3 },
    });

    const result = await answerStudyExercise(USER_ID, EXERCISE_ID, "B");

    expect(result.correct).toBe(false);
    expect(result.rating).toBe("again");
    expect(result.srs).toMatchObject({
      masteryLevel: 1,
      intervalDays: 0,
      easeFactor: 2.3,
      lapseCount: 1,
      lastReviewResult: "again",
    });
    expect(result.correctAnswer).toBe("give up");
    const atomic = proxy.calls.find(isAtomicAnswer);
    expect(atomic?.params).toContain("again");
    expect(atomic?.params).toContain(false);
    expect(atomic?.params).toContain(1);
    expect(atomic?.params).toContain(2.3);
  });

  it("normalizes short answers across case, whitespace, apostrophes and trailing punctuation", async () => {
    const item = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      term: "don't give up",
      normalizedTerm: "don't give up",
      type: "PHRASAL_VERB",
      metadata: { baseVerb: "give" },
    });
    const shortExercise = exerciseRecord({
      kind: "short_answer",
      format: "phrasal_verb_replace",
      prompt: {
        prompt: "Replace the formal verb.",
        stem: "Replace 'abandon' with a phrasal verb: They had to ___.",
      },
      answerKey: {
        acceptedAnswers: ["don't give up", "quit"],
        explanation: "Don't give up means no abandones.",
      },
    });

    for (const [answer, expected] of [
      ["  DON’T   GIVE UP! ", true],
      ["Quit.", true],
      ["Don’t give up…", true],
      ["give in", false],
    ] as const) {
      answerDb({
        exercise: shortExercise,
        item,
        stats: { dailyLimit: 10, reviewedToday: 1, dueCount: 0 },
      });
      const result = await answerStudyExercise(USER_ID, EXERCISE_ID, answer);
      expect(result.correct).toBe(expected);
      expect(result.rating).toBe(expected ? "good" : "again");
      expect(result.correctAnswer).toBe("don't give up");
    }

    // Matches the item term even when it is not listed in acceptedAnswers.
    answerDb({
      exercise: exerciseRecord({
        kind: "short_answer",
        format: "phrasal_verb_replace",
        prompt: {
          prompt: "Answer.",
          stem: "Say the phrasal verb.",
        },
        answerKey: {
          acceptedAnswers: ["quit"],
          explanation: "Give up means abandon.",
        },
      }),
      item,
      stats: { dailyLimit: 10, reviewedToday: 1, dueCount: 0 },
    });
    const byTerm = await answerStudyExercise(
      USER_ID,
      EXERCISE_ID,
      "DON’T  GIVE UP!",
    );
    expect(byTerm.correct).toBe(true);
  });

  it("replays a stored result for an already answered exercise without extra SRS or review writes", async () => {
    const storedSrs = {
      masteryLevel: 3,
      intervalDays: 8,
      easeFactor: 2.5,
      nextReviewAt: "2027-01-08T12:00:00.000Z",
      lapseCount: 0,
      timesReviewed: 3,
      lastReviewResult: "good",
    };
    const storedResult = {
      correct: true,
      correctAnswer: "give up",
      explanation: "Give up means abandon.",
      rating: "good",
      srs: storedSrs,
    };
    const proxy = answerDb({
      exercise: exerciseRecord({
        status: "answered",
        result: storedResult,
        isCorrect: true,
        rating: "good",
      }),
      stats: { dailyLimit: 10, reviewedToday: 4, dueCount: 2 },
    });

    const first = await answerStudyExercise(USER_ID, EXERCISE_ID, "anything");
    const second = await answerStudyExercise(USER_ID, EXERCISE_ID, "again");

    expect(first).toEqual({
      ...storedResult,
      reviewedToday: 4,
      dailyLimit: 10,
      dueCount: 2,
    });
    expect(second).toEqual(first);
    expect(proxy.calls.some(isAtomicAnswer)).toBe(false);
    expect(
      proxy.calls.some((call) =>
        call.sql.toLowerCase().includes("insert into item_reviews"),
      ),
    ).toBe(false);
    expect(
      proxy.calls.some((call) =>
        call.sql.toLowerCase().includes("update learning_items"),
      ),
    ).toBe(false);
  });

  it("falls back to current item SRS for a stored result without srs", async () => {
    const item = makeItemRow({
      id: ITEM_ID,
      userId: USER_ID,
      masteryLevel: 2,
      intervalDays: 3,
      easeFactor: 2.5,
      lapseCount: 0,
      timesReviewed: 2,
      lastReviewResult: "good",
    });
    answerDb({
      exercise: exerciseRecord({
        status: "answered",
        result: {
          correct: true,
          correctAnswer: "give up",
          explanation: "Give up means abandon.",
          rating: "good",
        },
      }),
      item,
    });

    const result = await answerStudyExercise(USER_ID, EXERCISE_ID, "give up");
    expect(result.srs).toMatchObject({
      masteryLevel: 2,
      intervalDays: 3,
      nextReviewAt: item.nextReviewAt.toISOString(),
      timesReviewed: 2,
    });
    expect(result.rating).toBe("good");
  });

  it("returns 409 EXERCISE_EXPIRED for stale pending exercises without side effects", async () => {
    const stale = exerciseRecord();
    const proxy = answerDb({
      exercise: stale,
      atomicRows: [],
      rereadExercise: stale,
    });

    await expect(
      answerStudyExercise(USER_ID, EXERCISE_ID, "A"),
    ).rejects.toMatchObject({
      status: 409,
      code: "EXERCISE_EXPIRED",
    });
    const atomic = proxy.calls.find(isAtomicAnswer);
    expect(atomic?.sql.toLowerCase()).toContain("expires_at > now()");
    expect(proxy.calls.filter(isStatsQuery)).toHaveLength(0);
  });

  it("returns 409 EXERCISE_EXPIRED for superseded exercises", async () => {
    const superseded = exerciseRecord({ status: "superseded" });
    const proxy = answerDb({ exercise: superseded });

    await expect(
      answerStudyExercise(USER_ID, EXERCISE_ID, "A"),
    ).rejects.toMatchObject({
      status: 409,
      code: "EXERCISE_EXPIRED",
    });
    expect(proxy.calls.some(isAtomicAnswer)).toBe(false);
  });

  it("returns 404 for missing or foreign exercises", async () => {
    const proxy = createProxyDb((call) => {
      if (
        call.method === "execute" &&
        call.sql.toLowerCase().includes("from study_exercises")
      ) {
        return [];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    await expect(
      answerStudyExercise(USER_ID, EXERCISE_ID, "A"),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(proxy.calls).toHaveLength(1);

    await expect(
      answerStudyExercise(USER_ID, "not-a-uuid", "A"),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });
});
