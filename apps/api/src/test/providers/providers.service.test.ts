import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createProxyDb,
  isProviderSelect,
  makeProviderRow,
  OTHER_USER_ID,
  providerValues,
  TEST_USER_ID,
} from "../helpers/proxy-db";

const hoisted = vi.hoisted(() => ({
  postProviderCompletion: vi.fn(),
  dbState: { db: null as unknown },
}));

vi.mock("../../lib/provider-request", () => ({
  postProviderCompletion: hoisted.postProviderCompletion,
}));

vi.mock("../../db", () => ({
  getDb: () => hoisted.dbState.db,
}));

import {
  getActiveProviderConfig,
  testProvider,
} from "../../modules/providers/providers.service";

const userAProvider = makeProviderRow({
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  userId: TEST_USER_ID,
  apiKey: "user-a-secret",
  model: "model-a",
});
const userBProvider = makeProviderRow({
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  userId: OTHER_USER_ID,
  apiKey: "user-b-secret",
  model: "model-b",
});

function installDb(rows = [userAProvider, userBProvider]) {
  const proxy = createProxyDb((call) => {
    if (!isProviderSelect(call))
      throw new Error(`unexpected query: ${call.sql}`);
    const sql = call.sql.toLowerCase();
    if (sql.includes('"ai_providers"."id"')) {
      return rows
        .filter(
          (row) =>
            call.params.includes(row.id) && call.params.includes(row.userId),
        )
        .map(providerValues);
    }
    if (!sql.includes('"ai_providers"."user_id"')) return [];
    return rows
      .filter(
        (row) =>
          call.params.includes(row.userId) &&
          (row.isActive || !sql.includes('"ai_providers"."is_active"')),
      )
      .map(providerValues);
  });
  hoisted.dbState.db = proxy.db;
  return proxy;
}

beforeEach(() => {
  hoisted.postProviderCompletion.mockReset();
});

describe("providers service", () => {
  it("resolves the active provider scoped to the requesting user", async () => {
    const proxy = installDb();

    const a = await getActiveProviderConfig(TEST_USER_ID);
    expect(a).toMatchObject({
      id: userAProvider.id,
      model: "model-a",
      apiKey: "user-a-secret",
    });

    const b = await getActiveProviderConfig(OTHER_USER_ID);
    expect(b).toMatchObject({
      id: userBProvider.id,
      model: "model-b",
      apiKey: "user-b-secret",
    });

    const queries = proxy.calls.filter(isProviderSelect);
    expect(queries[0]?.sql.toLowerCase()).toContain('"ai_providers"."user_id"');
    expect(queries[0]?.params).toContain(TEST_USER_ID);
    expect(queries[0]?.params).not.toContain(OTHER_USER_ID);
    expect(queries[1]?.params).toContain(OTHER_USER_ID);
    expect(queries[1]?.params).not.toContain(TEST_USER_ID);
  });

  it("returns null when the user has no active provider", async () => {
    installDb([{ ...userAProvider, isActive: false }]);

    await expect(getActiveProviderConfig(TEST_USER_ID)).resolves.toBeNull();
  });

  it("tests only the requesting user's saved provider", async () => {
    hoisted.postProviderCompletion.mockResolvedValue({
      status: 200,
      text: JSON.stringify({
        choices: [{ message: { content: "OK" } }],
      }),
    });
    installDb();

    await testProvider(TEST_USER_ID, userAProvider.id);

    expect(hoisted.postProviderCompletion).toHaveBeenCalledTimes(1);
    expect(hoisted.postProviderCompletion.mock.calls[0]?.slice(0, 2)).toEqual([
      "https://provider.example/v1",
      "user-a-secret",
    ]);
    const body = JSON.parse(
      hoisted.postProviderCompletion.mock.calls[0]?.[2] as string,
    );
    expect(body.model).toBe("model-a");

    hoisted.postProviderCompletion.mockClear();
    await expect(
      testProvider(OTHER_USER_ID, userAProvider.id),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(hoisted.postProviderCompletion).not.toHaveBeenCalled();
  });

  it("maps provider connection failures to 502 AI_FAILED without the key", async () => {
    hoisted.postProviderCompletion.mockResolvedValue({
      status: 401,
      text: "unauthorized",
    });
    installDb();

    const error = await testProvider(TEST_USER_ID, userAProvider.id).catch(
      (err) => err,
    );
    expect(error).toMatchObject({
      status: 502,
      code: "AI_FAILED",
      message: "Provider connection failed (401)",
    });
    expect(String(error.message)).not.toContain("user-a-secret");
  });
});
