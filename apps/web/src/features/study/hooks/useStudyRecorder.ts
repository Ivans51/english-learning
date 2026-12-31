import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const RECORDING_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

export interface StudyRecorder {
  recording: boolean;
  recordingSeconds: number;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
}

/**
 * Microphone capture for the speaking step: owns the MediaRecorder lifecycle
 * and elapsed-time ticker, and hands the finished blob to `onRecorded`.
 */
export function useStudyRecorder({
  ready,
  onBeforeStart,
  onError,
  onRecorded,
}: {
  /** When false, a finished recording is discarded silently (same as no word/pack). */
  ready: boolean;
  onBeforeStart: () => void;
  onError: (message: string) => void;
  onRecorded: (blob: Blob) => Promise<void>;
}): StudyRecorder {
  const { t } = useTranslation();
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Tick the elapsed-time indicator while a speaking answer is being recorded.
  useEffect(() => {
    if (!recording) return;
    setRecordingSeconds(0);
    const interval = window.setInterval(() => {
      setRecordingSeconds((seconds) => seconds + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [recording]);

  const startRecording = async () => {
    onBeforeStart();
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      onError(t("study.micError"));
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError(t("study.micError"));
      return;
    }

    try {
      const mimeType = RECORDING_MIME_CANDIDATES.find(
        (type) => MediaRecorder.isTypeSupported?.(type) ?? false,
      );
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        setRecording(false);
        onError(t("study.training.speechCheckError"));
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        setRecording(false);
        if (!ready) return;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size === 0) {
          onError(t("study.training.noSpeech"));
          return;
        }
        void onRecorded(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      stream.getTracks().forEach((track) => {
        track.stop();
      });
      onError(t("study.micError"));
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      return;
    }
    setRecording(false);
  };

  return { recording, recordingSeconds, startRecording, stopRecording };
}
