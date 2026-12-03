import type {
  CheckMeaningResponse,
  CheckSpeechResponse,
  CheckWritingResponse,
} from "@english-learning/shared";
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

/** Score a typed attempt (free, no AI). */
export async function checkWriting(
  expectedText: string,
  actualText: string,
  token: string | null,
): Promise<CheckWritingResponse> {
  const res = await apiFetch("/api/practice/check-writing", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedText, actualText }),
  });
  return (await res.json()) as CheckWritingResponse;
}

/** AI-grade a typed "what does this word mean?" answer. */
export async function checkMeaning(
  term: string,
  expected: string,
  actual: string,
  token: string | null,
): Promise<CheckMeaningResponse> {
  const res = await apiFetch("/api/practice/check-meaning", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ term, expected, actual }),
  });
  return (await res.json()) as CheckMeaningResponse;
}

/** Score a spoken attempt (Cloudflare Whisper). */
export async function checkSpeech(
  audioBlob: Blob,
  expectedText: string,
  token: string | null,
): Promise<CheckSpeechResponse> {
  const form = new FormData();
  form.append("audio", audioBlob, "recording.webm");
  form.append("expectedText", expectedText);
  const res = await apiFetch("/api/practice/check-speech", token, {
    method: "POST",
    body: form,
  });
  return (await res.json()) as CheckSpeechResponse;
}
