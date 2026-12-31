import { useCallback, useEffect, useState } from "react";
import { useSpeechAudio } from "@/hooks/useSpeechAudio";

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
  const { play, stop: stopAudio } = useSpeechAudio();
  const [speakingText, setSpeakingText] = useState<string | null>(null);

  const stop = useCallback(() => {
    stopAudio();
    setSpeakingText(null);
  }, [stopAudio]);

  // Never keep playing (or holding a blob URL) after the chat closes.
  useEffect(() => stop, [stop]);

  const speak = useCallback(
    async (text: string) => {
      if (speakingText === text) {
        stop();
        return;
      }

      stop();
      setSpeakingText(text);

      try {
        await play(text, {
          fallbackToSpeechSynthesis: true,
          onDone: stop,
        });
      } catch {
        stop();
      }
    },
    [speakingText, stop, play],
  );

  return { speak, speakingText };
}
