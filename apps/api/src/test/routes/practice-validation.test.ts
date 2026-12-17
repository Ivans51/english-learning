import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { transcribeAudio } from "../../lib/cloudflare";
import { routes } from "../../modules/practice/practice.routes";

vi.mock("../../lib/cloudflare", () => ({
  generateSpeech: vi.fn(),
  transcribeAudio: vi.fn(),
}));

const app = new Hono().route("/api", routes);
const reference = ` ${"We ".repeat(65)}go! `;

function checkSpeech(expectedText: string) {
  const body = new FormData();
  body.set("audio", new File(["clip"], "recording.webm"));
  body.set("expectedText", expectedText);
  return app.request("/api/practice/check-speech", { method: "POST", body });
}

describe("speech practice", () => {
  beforeEach(() => {
    vi.mocked(transcribeAudio).mockReset();
  });

  it.each(["", `${reference}x`])(
    "rejects out of range reference text before transcription",
    async (expectedText) => {
      const res = await checkSpeech(expectedText);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Invalid expectedText",
        code: "VALIDATION_ERROR",
      });
      expect(transcribeAudio).not.toHaveBeenCalled();
    },
  );

  it("scores a 200 character reference and counts repeated expected words", async () => {
    vi.mocked(transcribeAudio).mockResolvedValue("we");

    const res = await checkSpeech(reference);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      expectedText: reference,
      transcript: "we",
      score: 98,
      passed: true,
      missedWords: ["go"],
    });
  });
});
