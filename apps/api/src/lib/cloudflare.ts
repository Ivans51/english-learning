import { env, isCloudflareConfigured } from "../config/env";
import { cloudflareNotConfiguredError, HttpError } from "./errors";
import { captureException } from "./sentry";

/**
 * Adapter for Cloudflare Workers AI (REST) — the only file that talks to it.
 *
 * Used by the dictation/practice exercise:
 * - TTS: Deepgram Aura 2 (`@cf/deepgram/aura-2-en`) turns a sentence into audio.
 * - STT: Whisper Large v3 Turbo (`@cf/openai/whisper-large-v3-turbo`) turns a
 *   recorded clip into text.
 *
 * Credentials are optional so the API boots without them; the routes answer
 * 503 `CLOUDFLARE_NOT_CONFIGURED` until both are set.
 */

const TTS_MODEL = "@cf/deepgram/aura-2-en";
const STT_MODEL = "@cf/openai/whisper-large-v3-turbo";
/** Default Aura 2 voice; other options: asteria, orion, arcas. */
const TTS_SPEAKER = "luna";

const baseUrl = () =>
  `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run`;

function assertConfigured(): void {
  if (!isCloudflareConfigured()) throw cloudflareNotConfiguredError();
}

export interface SpeechAudio {
  audioBuffer: ArrayBuffer;
  contentType: string;
}

/** Text → speech (Deepgram Aura 2). Returns raw audio bytes. */
export async function generateSpeech(text: string): Promise<SpeechAudio> {
  assertConfigured();

  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/${TTS_MODEL}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text, speaker: TTS_SPEAKER }),
    });
  } catch (err) {
    captureException(err, { stage: "cloudflare.tts" });
    throw new HttpError(502, "AI_FAILED", "Cloudflare TTS request failed");
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    captureException(new Error(`Cloudflare TTS ${res.status}: ${detail}`), {
      stage: "cloudflare.tts",
    });
    throw new HttpError(502, "AI_FAILED", "Cloudflare TTS failed");
  }

  return {
    audioBuffer: await res.arrayBuffer(),
    contentType: res.headers.get("content-type") ?? "audio/mpeg",
  };
}

/** Speech → text (Whisper Large v3 Turbo). `audio` is a recorded clip. */
export async function transcribeAudio(audio: File): Promise<string> {
  assertConfigured();

  const base64 = Buffer.from(await audio.arrayBuffer()).toString("base64");

  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/${STT_MODEL}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ audio: base64, language: "en" }),
    });
  } catch (err) {
    captureException(err, { stage: "cloudflare.stt" });
    throw new HttpError(502, "AI_FAILED", "Cloudflare STT request failed");
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    captureException(new Error(`Cloudflare STT ${res.status}: ${detail}`), {
      stage: "cloudflare.stt",
    });
    throw new HttpError(502, "AI_FAILED", "Cloudflare STT failed");
  }

  const data = (await res.json().catch(() => null)) as {
    result?: { text?: string };
  } | null;
  return (data?.result?.text ?? "").trim();
}
