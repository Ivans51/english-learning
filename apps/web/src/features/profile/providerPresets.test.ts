import { describe, expect, it } from "vitest";
import { PROVIDER_PRESETS } from "./providerPresets";

describe("PROVIDER_PRESETS", () => {
  it("uses literal loopback IPs for local server presets", () => {
    const localPresets = PROVIDER_PRESETS.filter(
      (preset) => preset.id === "ollama" || preset.id === "lmstudio",
    );

    expect(localPresets.map((preset) => preset.baseUrl)).toEqual([
      "http://127.0.0.1:11434/v1",
      "http://127.0.0.1:1234/v1",
    ]);
    for (const preset of localPresets) {
      expect(preset.baseUrl).not.toContain("localhost");
    }
  });
});
