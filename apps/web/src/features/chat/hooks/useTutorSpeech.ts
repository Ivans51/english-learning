import { useAuth } from "@clerk/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchSpeech } from "@/features/practice/practice.api";

export interface UseTutorSpeech {
  /** Play `text`, or stop it when the same text is already playing. */
  speak: (text: string) => Promise<void>;
  /** The text currently being spoken, so one bubble can show the stop icon. */
  speakingText: string | null;
}

/**
 * Plays a tutor reply out loud: Cloudflare TTS (the same `/api/practice/tts`
 * endpoint the study tabs use) with the browser's own voice as a fallback.
 *
 * One player is shared by the whole conversation, so starting a reply stops the
 * previous one instead of overlapping.
 */
export function useTutorSpeech(): UseTutorSpeech {
  const { getToken } = useAuth();
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  /** Bumped on every play/stop so a late fetch can't start over a newer tap. */
  const requestRef = useRef(0);

  const stop = useCallback(() => {
    requestRef.current += 1;
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingText(null);
  }, []);

  // Never keep playing (or holding a blob URL) after the chat closes.
  useEffect(() => stop, [stop]);

  const speak = useCallback(
    async (text: string) => {
      if (speakingText === text) {
        stop();
        return;
      }

      stop();
      const request = ++requestRef.current;
      setSpeakingText(text);

      try {
        const blob = await fetchSpeech(text, await getToken());
        if (request !== requestRef.current) return;
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = stop;
        audio.onerror = stop;
        await audio.play();
      } catch {
        if (request !== requestRef.current) return;
        // TTS unavailable (or blocked): fall back to the browser voice.
        try {
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = "en-US";
          utterance.onend = stop;
          utterance.onerror = stop;
          window.speechSynthesis.speak(utterance);
        } catch {
          stop();
        }
      }
    },
    [speakingText, stop, getToken],
  );

  return { speak, speakingText };
}
