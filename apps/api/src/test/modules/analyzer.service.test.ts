import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createProxyDb,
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
    providers: [] as import("../helpers/proxy-db").FakeProviderRow[],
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

import { analyzeText } from "../../modules/analyzer/analyzer.service";

const USER_ID = TEST_USER_ID;
const validOutput = {
  detectedSource: "en" as const,
  translations: ["rendirse", "abandonar"],
  phonetic: "/ɡɪv ʌp/",
  partOfSpeech: "phrasal verb",
  expressions: [
    {
      term: "give up",
      type: "PHRASAL_VERB" as const,
      translation: "rendirse",
      context: {
        sentence: "The team had to give up on the launch.",
        translation: "El equipo tuvo que abandonar el lanzamiento.",
        targetSurface: "give up",
      },
      metadata: { baseVerb: "give" },
    },
  ],
};

function duplicateTermOutput(term: string) {
  return {
    detectedSource: "en" as const,
    translations: ["rendirse"],
    phonetic: null,
    partOfSpeech: null,
    expressions: [
      {
        term,
        type: "VOCAB" as const,
        translation: "rendirse",
        context: {
          sentence: `They had to ${term} quickly.`,
          translation: null,
          targetSurface: term,
        },
        metadata: { partOfSpeech: "noun" },
      },
      {
        term: term.toUpperCase(),
        type: "VOCAB" as const,
        translation: "rendirse",
        context: {
          sentence: `They had to ${term} quickly.`,
          translation: null,
          targetSurface: term,
        },
        metadata: { partOfSpeech: "noun" },
      },
    ],
  };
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

function installDb(providers = hoisted.providers) {
  const proxy = createProxyDb((call) => {
    if (isProviderSelect(call)) return respondProviderSelect(call, providers);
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

const defaultProvider = makeProviderRow({
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  userId: USER_ID,
  baseUrl: "https://provider.example/v1",
  apiKey: "secret-key",
  model: "custom-model",
});

beforeEach(() => {
  hoisted.postProviderCompletion.mockReset();
  hoisted.captureException.mockReset();
  hoisted.providers = [defaultProvider];
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("analyzer service", () => {
  it("uses the active custom provider and logs usage with its model and tokens", async () => {
    mockProviderSuccess(validOutput, 123);
    const proxy = installDb();

    const result = await analyzeText(USER_ID, {
      text: "They had to give up on the launch.",
      source: "auto",
      target: "es",
    });

    expect(result).toEqual(validOutput);
    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(1);
    expect(hoisted.postProviderCompletion.mock.calls[0]?.slice(0, 2)).toEqual([
      "https://provider.example/v1",
      "secret-key",
    ]);
    const body = requestBody();
    expect(body).toMatchObject({
      model: "custom-model",
      response_format: { type: "json_object" },
      temperature: 0.2,
    });
    expect(body.messages[0]?.role).toBe("system");
    expect(body.messages[0]?.content).toContain("detectedSource");
    expect(body.messages[0]?.content).toContain("PHRASAL_VERB");
    expect(body.messages[1]).toMatchObject({
      role: "user",
      content: expect.stringContaining("They had to give up on the launch."),
    });

    const providerQuery = providerQueries(proxy.calls)[0];
    expect(providerQuery?.sql.toLowerCase()).toContain(
      '"ai_providers"."user_id"',
    );
    expect(providerQuery?.sql.toLowerCase()).toContain(
      '"ai_providers"."is_active"',
    );
    expect(providerQuery?.params).toContain(USER_ID);

    const writes = usageWrites(proxy.calls);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([
      USER_ID,
      "analyze",
      "custom-model",
      123,
    ]);
    expect(hoisted.captureException).not.toHaveBeenCalled();
    expectNoSecretsLogged("They had to give up on the launch.", "secret-key");
  });

  it("fails fast with 412 NO_AI_PROVIDER when the user has no active provider", async () => {
    hoisted.providers = [];
    const proxy = installDb();

    await expect(
      analyzeText(USER_ID, {
        text: "They had to give up on the launch.",
        source: "auto",
        target: "es",
      }),
    ).rejects.toMatchObject({
      status: 412,
      code: "NO_AI_PROVIDER",
    });

    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(providerQueries(proxy.calls)).toHaveLength(1);
    expect(providerQueries(proxy.calls)[0]?.params).toContain(USER_ID);
  });

  it("never uses another user's active provider", async () => {
    hoisted.providers = [
      makeProviderRow({
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        userId: OTHER_USER_ID,
        apiKey: "other-secret",
        model: "other-model",
      }),
    ];
    const proxy = installDb();

    await expect(
      analyzeText(USER_ID, {
        text: "hello",
        source: "auto",
        target: "es",
      }),
    ).rejects.toMatchObject({
      status: 412,
      code: "NO_AI_PROVIDER",
    });

    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(providerQueries(proxy.calls)[0]?.params).toContain(USER_ID);
    expect(providerQueries(proxy.calls)[0]?.params).not.toContain(
      OTHER_USER_ID,
    );
  });

  it("repairs one invalid JSON response, aggregates tokens and uses the provider model", async () => {
    hoisted.postProviderCompletion
      .mockResolvedValueOnce({
        status: 200,
        text: JSON.stringify({
          choices: [
            {
              message: {
                content: '{"leak": "MODEL_RAW_SECRET"',
              },
            },
          ],
          usage: { total_tokens: 40 },
        }),
      })
      .mockResolvedValueOnce(providerResponse(validOutput, 15));
    const proxy = installDb();

    const result = await analyzeText(USER_ID, {
      text: "USER_RAW_SECRET please explain give up",
      source: "auto",
      target: "es",
    });

    expect(result).toEqual(validOutput);
    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);

    const secondBody = requestBody(1);
    expect(secondBody.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: "assistant",
          content: '{"leak": "MODEL_RAW_SECRET"',
        }),
        expect.objectContaining({
          role: "user",
          content: expect.stringContaining(
            "Your previous response could not be validated.",
          ),
        }),
      ]),
    );

    const writes = usageWrites(proxy.calls);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([USER_ID, "analyze", "custom-model", 55]);
    expectNoSecretsLogged("USER_RAW_SECRET", "MODEL_RAW_SECRET", "give up");
  });

  it("fails with 502 AI_FAILED without usage after exhausting one repair and never logs raw text", async () => {
    const invalid = duplicateTermOutput("MODEL_RAW_SECRET");
    hoisted.postProviderCompletion
      .mockResolvedValueOnce(providerResponse(invalid, 10))
      .mockResolvedValueOnce(providerResponse(invalid, 20));
    const proxy = installDb();

    await expect(
      analyzeText(USER_ID, {
        text: "USER_RAW_SECRET sentence with MODEL_RAW_SECRET",
        source: "auto",
        target: "es",
      }),
    ).rejects.toMatchObject({
      status: 502,
      code: "AI_FAILED",
    });

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(hoisted.captureException).toHaveBeenCalled();
    const issues = hoisted.captureException.mock.calls[0]?.[1];
    expect(serialized(issues)).toContain("Duplicate expression term");
    expectNoSecretsLogged("USER_RAW_SECRET", "MODEL_RAW_SECRET");
  });
});
