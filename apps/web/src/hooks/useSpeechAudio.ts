import { useAuth } from "@clerk/react";
import { useCallback, useEffect, useRef } from "react";
import { fetchSpeech } from "@/features/practice/practice.api";

export interface SpeechPlaybackOptions {
  /** Playback rate for the audio element (and browser fallback voice). */
  playbackRate?: number;
  /** Fall back to browser speechSynthesis when TTS is unavailable. */
  fallbackToSpeechSynthesis?: boolean;
  /** Called when playback finishes (or the browser fallback finishes). */
  onDone?: () => void;
}

export interface SpeechAudio {
  /** Fetch and play TTS, returning a boolean or rejecting with the TTS error. */
  play: (text: string, options?: SpeechPlaybackOptions) => Promise<void>;
  /** Cancel any in-flight request/playback and browser speech. */
  stop: () => void;
}

/**
 * Shared audio/TTS player: fetches `/api/practice/tts`, plays the blob URL and
 * revokes it on end, error, cancellation or unmount.
 */
export function useSpeechAudio(): SpeechAudio {
  const { getToken } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  /** Bumped on every play/stop so a late fetch can't start over a newer tap. */
  const requestRef = useRef(0);
  /** Resolves the pending playback promise when stop() cancels an active play. */
  const cancelPlaybackRef = useRef<(() => void) | null>(null);

  const cleanup = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    requestRef.current += 1;
    cancelPlaybackRef.current?.();
    cancelPlaybackRef.current = null;
    cleanup();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [cleanup]);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    async (text: string, options: SpeechPlaybackOptions = {}) => {
      const {
        playbackRate = 1,
        fallbackToSpeechSynthesis = false,
        onDone,
      } = options;
      stop();
      const request = ++requestRef.current;
      let settled = false;

      const finish = () => {
        if (settled || request !== requestRef.current) return;
        settled = true;
        cleanup();
        onDone?.();
      };

      const playFallback = () => {
        cleanup();
        try {
          if (
            typeof window !== "undefined" &&
            "speechSynthesis" in window &&
            typeof SpeechSynthesisUtterance !== "undefined"
          ) {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = "en-US";
            utterance.rate = playbackRate;
            utterance.onend = finish;
            utterance.onerror = finish;
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utterance);
          } else {
            finish();
          }
        } catch {
          finish();
        }
      };

      try {
        const blob = await fetchSpeech(text, await getToken());
        if (request !== requestRef.current) return;
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.playbackRate = playbackRate;

        await new Promise<void>((resolve, reject) => {
          let handled = false;

          const cancel = () => {
            if (handled) return;
            handled = true;
            settle();
          };

          const settle = () => {
            if (cancelPlaybackRef.current === cancel) {
              cancelPlaybackRef.current = null;
            }
            resolve();
          };

          cancelPlaybackRef.current = cancel;

          const handleAudioFailure = (error: unknown) => {
            if (handled) return;
            handled = true;
            if (request !== requestRef.current || settled) {
              settle();
              return;
            }
            if (!fallbackToSpeechSynthesis) {
              if (cancelPlaybackRef.current === cancel) {
                cancelPlaybackRef.current = null;
              }
              reject(error);
              return;
            }
            playFallback();
            settle();
          };

          audio.onended = () => {
            if (handled) return;
            handled = true;
            finish();
            settle();
          };
          audio.onerror = () => {
            handleAudioFailure(new Error("Audio playback failed"));
          };
          audio.play().catch(handleAudioFailure);
        });
      } catch (error) {
        if (request !== requestRef.current || settled) return;
        if (!fallbackToSpeechSynthesis) {
          cleanup();
          throw error;
        }
        playFallback();
      }
    },
    [cleanup, getToken, stop],
  );

  return { play, stop };
}
