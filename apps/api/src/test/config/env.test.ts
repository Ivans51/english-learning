import { describe, expect, it } from "vitest";
import { parseEnv } from "../../config/env";

describe("environment config", () => {
  it("boots and validates in development without any AI key", () => {
    const parsed = parseEnv({}, false);

    expect(parsed.PORT).toBe(3000);
    expect(parsed.CORS_ORIGIN).toBe("http://localhost:5173");
    expect(parsed).not.toHaveProperty("MISTRAL_API_KEY");
  });

  it("validates production env without MISTRAL_API_KEY and ignores it when present", () => {
    const parsed = parseEnv(
      {
        NODE_ENV: "production",
        DATABASE_URL: "postgres://example",
        CLERK_SECRET_KEY: "sk_test_example",
        MISTRAL_API_KEY: "legacy-key",
      },
      true,
    );

    expect(parsed.DATABASE_URL).toBe("postgres://example");
    expect(parsed.CLERK_SECRET_KEY).toBe("sk_test_example");
    expect(parsed).not.toHaveProperty("MISTRAL_API_KEY");
  });

  it("still requires database and Clerk secrets in production", () => {
    expect(() => parseEnv({ NODE_ENV: "production" }, true)).toThrow(
      /Invalid environment configuration/,
    );
  });
});
