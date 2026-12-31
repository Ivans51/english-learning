import { apiFetch } from "@/lib/api";

/** Text → audio bytes (Cloudflare TTS). */
export async function fetchSpeech(
  text: string,
  token: string | null,
): Promise<Blob> {
  const res = await apiFetch("/api/practice/tts", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  return res.blob();
}
