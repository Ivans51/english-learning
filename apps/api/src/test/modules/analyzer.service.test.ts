import { beforeEach, describe, expect, it, vi } from "vitest";
import { MISTRAL_MODEL } from "../../lib/mistral";
import { createProxyDb, type ProxyCall } from "../helpers/proxy-db";

const hoisted = vi.hoisted(() => {
  process.env.MISTRAL_API_KEY = "test-mistral-key";
  return {
    mistralComplete: vi.fn(),
    provider: null as {
      id: string;
      updatedAt: Date;
      baseUrl: string;
      apiKey: string;
      model: string;
    } | null,
    postProviderCompletion: vi.fn(),
    captureException: vi.fn(),
    dbState: { db: null as unknown },
  };
});

vi.mock("@mistralai/mistralai", () => {
  class Mistral {
    chat = { complete: hoisted.mistralComplete };
  }
  return { Mistral };
});

vi.mock("../../lib/provider-request", () => ({
  postProviderCompletion: hoisted.postProviderCompletion,
}));

vi.mock("../../lib/sentry", () => ({
  captureException: hoisted.captureException,
}));

vi.mock("../../modules/providers/providers.service", () => ({
  getActiveProviderConfig: vi.fn(async () => hoisted.provider),
}));

vi.mock("../../db", () => ({
  getDb: () => hoisted.dbState.db,
}));

import { analyzeText } from "../../modules/analyzer/analyzer.service";

const USER_ID = "11111111-1111-4111-8111-111111111111";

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

function usageWrites(calls: ProxyCall[]): ProxyCall[] {
  return calls.filter(
    (call) =>
      call.method === "execute" &&
      call.sql.includes('insert into "ai_usage_logs"'),
  );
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

beforeEach(() => {
  hoisted.mistralComplete.mockReset();
  hoisted.postProviderCompletion.mockReset();
  hoisted.captureException.mockReset();
  hoisted.provider = null;
  hoisted.dbState.db = createProxyDb((call) => {
    if (
      call.method === "execute" &&
      call.sql.includes('insert into "ai_usage_logs"')
    ) {
      return [];
    }
    throw new Error(`unexpected query: ${call.sql}`);
  }).db;
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("analyzer service", () => {
  it("makes one JSON-mode call and logs usage action, model and tokens", async () => {
    hoisted.mistralComplete.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(validOutput) } }],
      usage: { totalTokens: 123 },
    });
    const proxy = createProxyDb((call) => {
      if (
        call.method === "execute" &&
        call.sql.includes('insert into "ai_usage_logs"')
      ) {
        return [];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    const result = await analyzeText(USER_ID, {
      text: "They had to give up on the launch.",
      source: "auto",
      target: "es",
    });

    expect(result).toEqual(validOutput);
    expect(hoisted.mistralComplete).toHaveBeenCalledTimes(1);
    const request = hoisted.mistralComplete.mock.calls[0]?.[0];
    expect(request).toMatchObject({
      model: MISTRAL_MODEL,
      responseFormat: { type: "json_object" },
      temperature: 0.2,
    });
    expect(request.messages[0].role).toBe("system");
    expect(request.messages[0].content).toContain("detectedSource");
    expect(request.messages[0].content).toContain("PHRASAL_VERB");
    expect(request.messages[1]).toMatchObject({
      role: "user",
      content: expect.stringContaining("They had to give up on the launch."),
    });

    const writes = usageWrites(proxy.calls);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([USER_ID, "analyze", MISTRAL_MODEL, 123]);
    expect(hoisted.captureException).not.toHaveBeenCalled();
    expectNoSecretsLogged("They had to give up on the launch.");
  });

  it("repairs one invalid JSON response, aggregates tokens and uses the provider model", async () => {
    hoisted.provider = {
      id: "provider-1",
      updatedAt: new Date("2026-12-31T12:00:00.000Z"),
      baseUrl: "https://provider.example/v1",
      apiKey: "secret-key",
      model: "custom-model",
    };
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
      .mockResolvedValueOnce({
        status: 200,
        text: JSON.stringify({
          choices: [{ message: { content: JSON.stringify(validOutput) } }],
          usage: { total_tokens: 15 },
        }),
      });
    const proxy = createProxyDb((call) => {
      if (
        call.method === "execute" &&
        call.sql.includes('insert into "ai_usage_logs"')
      ) {
        return [];
      }
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

    const result = await analyzeText(USER_ID, {
      text: "USER_RAW_SECRET please explain give up",
      source: "auto",
      target: "es",
    });

    expect(result).toEqual(validOutput);
    expect(hoisted.mistralComplete).not.toHaveBeenCalled();
    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(2);

    const firstBody = JSON.parse(
      hoisted.postProviderCompletion.mock.calls[0]?.[2] as string,
    );
    const secondBody = JSON.parse(
      hoisted.postProviderCompletion.mock.calls[1]?.[2] as string,
    );
    expect(firstBody).toMatchObject({
      model: "custom-model",
      response_format: { type: "json_object" },
    });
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
    hoisted.mistralComplete
      .mockResolvedValueOnce({
        choices: [{ message: { content: JSON.stringify(invalid) } }],
        usage: { totalTokens: 10 },
      })
      .mockResolvedValueOnce({
        choices: [{ message: { content: JSON.stringify(invalid) } }],
        usage: { totalTokens: 20 },
      });
    const proxy = createProxyDb((call) => {
      throw new Error(`unexpected query: ${call.sql}`);
    });
    hoisted.dbState.db = proxy.db;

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

    expect(hoisted.mistralComplete).toHaveBeenCalledTimes(2);
    expect(usageWrites(proxy.calls)).toHaveLength(0);
    expect(hoisted.captureException).toHaveBeenCalled();
    const issues = hoisted.captureException.mock.calls[0]?.[1];
    expect(serialized(issues)).toContain("Duplicate expression term");
    expectNoSecretsLogged("USER_RAW_SECRET", "MODEL_RAW_SECRET");
  });
});
