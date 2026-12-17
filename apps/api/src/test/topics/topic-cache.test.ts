import type { TopicContent } from "@english-learning/shared";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { topics } from "../../db/schema";
import { completeJson } from "../../lib/mistral";
import type { AuthEnv } from "../../middlewares/auth.middleware";
import { getActiveProviderConfig } from "../../modules/providers/providers.service";
import { routes } from "../../modules/topics/topics.routes";
import { getOrCreateByClerkId } from "../../modules/users/users.service";

vi.mock("../../db", () => ({ getDb: vi.fn() }));
vi.mock("../../lib/mistral", () => ({
  completeJson: vi.fn(),
  MISTRAL_MODEL: "server-model",
}));
vi.mock("../../modules/providers/providers.service", () => ({
  getActiveProviderConfig: vi.fn(),
}));
vi.mock("../../modules/users/users.service", () => ({
  getOrCreateByClerkId: vi.fn(),
}));

const content: TopicContent = {
  summary: "Use the present simple for routines.",
  rules: ["Use the present simple for routines."],
  examples: [
    {
      en: "I walk to work.",
      es: "Voy al trabajo a pie.",
      note: "Daily routine",
    },
  ],
  commonMistakes: [],
};
const readerId = "reader";
const provider = {
  baseUrl: "https://provider.example/v1",
  apiKey: "test-key",
  model: "custom-model",
};

const app = new Hono<AuthEnv>();
app.use("*", async (c, next) => {
  c.set("clerkUserId", "test-session");
  await next();
});
app.route("/", routes);

function topicFixture(createdByUserId: string | null, cached = false) {
  const selectTopic = vi.fn().mockResolvedValue([
    {
      id: "topic-id",
      slug: "routines",
      title: "Routines",
      level: "A1",
      summary: null,
      contentAi: cached ? content : null,
      createdByUserId,
    },
  ]);
  const writeTopic = vi.fn().mockResolvedValue([]);
  const set = vi.fn(() => ({ where: writeTopic }));
  const update = vi.fn(() => ({ set }));
  vi.mocked(getDb).mockReturnValue({
    select: () => ({ from: () => ({ where: selectTopic }) }),
    insert: () => ({ values: vi.fn().mockResolvedValue([]) }),
    update,
  } as unknown as ReturnType<typeof getDb>);

  return { update, set, writeTopic };
}

describe("topic explanation sharing", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getOrCreateByClerkId).mockResolvedValue({
      id: readerId,
      englishLevel: "A1",
    } as Awaited<ReturnType<typeof getOrCreateByClerkId>>);
    vi.mocked(completeJson).mockResolvedValue({ data: content });
  });

  it.each([null, "another-student", readerId])(
    "keeps custom output out of the shared cache (creator: %s)",
    async (creator) => {
      const { update } = topicFixture(creator);
      vi.mocked(getActiveProviderConfig).mockResolvedValue(provider);

      const response = await app.request("/topics/routines");

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ contentAi: content });
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(getActiveProviderConfig).toHaveBeenCalledWith(readerId);
      expect(completeJson).toHaveBeenCalledWith(
        expect.objectContaining({ provider }),
      );
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("still caches generation by the server provider", async () => {
    const { update, set, writeTopic } = topicFixture(null);
    vi.mocked(getActiveProviderConfig).mockResolvedValue(null);

    const response = await app.request("/topics/routines");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ contentAi: content });
    expect(completeJson).toHaveBeenCalledWith(
      expect.objectContaining({ provider: undefined }),
    );
    expect(update).toHaveBeenCalledWith(topics);
    expect(set).toHaveBeenCalledWith({ contentAi: content });
    expect(writeTopic).toHaveBeenCalledOnce();
  });

  it("serves existing cache entries without generating again", async () => {
    const { update } = topicFixture(null, true);

    const response = await app.request("/topics/routines");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ contentAi: content });
    expect(getActiveProviderConfig).not.toHaveBeenCalled();
    expect(completeJson).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});
