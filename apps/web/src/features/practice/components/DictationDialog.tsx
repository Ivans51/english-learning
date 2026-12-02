import { useAuth } from "@clerk/react";
import type {
  CheckSpeechResponse,
  CheckWritingResponse,
  PracticeSentence,
} from "@english-learning/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ApiError } from "@/lib/api";
import {
  checkSpeech,
  checkWriting,
  fetchSpeech,
  getRandomSentence,
} from "../practice.api";

type Mode = "write" | "speak";
type Result = CheckWritingResponse | CheckSpeechResponse;

/**
 * Dictation / copy exercise: hear (or read) a random sentence, then type it or
 * say it. Audio uses Cloudflare TTS; speech is transcribed with Cloudflare
 * Whisper. The whole flow is local to the browser except the API calls.
 */
export function DictationDialog() {
  const { getToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [sentence, setSentence] = useState<PracticeSentence | null>(null);
  const [mode, setMode] = useState<Mode>("write");
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const loadSentence = useCallback(async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    setTyped("");
    try {
      setSentence(await getRandomSentence(await getToken()));
    } catch (err) {
      setError((err as ApiError).message ?? "Could not load a sentence.");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  // Load a fresh sentence whenever the dialog opens.
  useEffect(() => {
    if (!open) return;
    void loadSentence();
  }, [open, loadSentence]);

  const play = async () => {
    if (!sentence) return;
    setPlaying(true);
    setError(null);
    try {
      const blob = await fetchSpeech(sentence.text, await getToken());
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setPlaying(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setPlaying(false);
      setError((err as ApiError).message ?? "Could not play the audio.");
    }
  };

  const submitWriting = async () => {
    if (!sentence || !typed.trim()) return;
    setError(null);
    try {
      setResult(await checkWriting(sentence.text, typed, await getToken()));
    } catch (err) {
      setError((err as ApiError).message ?? "Could not check the answer.");
    }
  };

  const startRecording = async () => {
    if (!sentence) return;
    setError(null);
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => {
          t.stop();
        });
        setRecording(false);
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        try {
          setResult(await checkSpeech(blob, sentence.text, await getToken()));
        } catch (err) {
          setError((err as ApiError).message ?? "Could not check the speech.");
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access was denied or is unavailable.");
    }
  };

  const stopRecording = () => recorderRef.current?.stop();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">🎧 Dictation</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Dictation practice</DialogTitle>
          <DialogDescription>
            Listen to the sentence, then type it or say it.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading sentence…</p>
        ) : sentence ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={play}
                disabled={playing}
              >
                {playing ? "Playing…" : "🔊 Listen"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setMode(mode === "write" ? "speak" : "write")}
              >
                {mode === "write" ? "Switch to speaking" : "Switch to writing"}
              </Button>
            </div>

            {mode === "write" ? (
              <div className="space-y-2">
                <Input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitWriting()}
                  placeholder="Type what you hear…"
                />
                <Button
                  size="sm"
                  onClick={submitWriting}
                  disabled={!typed.trim()}
                >
                  Check
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <Button
                  size="sm"
                  variant={recording ? "destructive" : "default"}
                  onClick={recording ? stopRecording : startRecording}
                >
                  {recording ? "⏹ Stop" : "🎤 Record"}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Say the sentence, then press Stop.
                </p>
              </div>
            )}

            {result && (
              <div className="space-y-2 rounded-md border p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant={result.passed ? "default" : "secondary"}>
                    {result.score}%
                  </Badge>
                  <span>{result.passed ? "✅ Passed" : "❌ Try again"}</span>
                </div>
                {"transcript" in result && (
                  <p className="text-muted-foreground">
                    Heard: “{result.transcript}”
                  </p>
                )}
                {result.missedWords.length > 0 && (
                  <p className="text-muted-foreground">
                    Missed: {result.missedWords.join(", ")}
                  </p>
                )}
                <details className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer">Show answer</summary>
                  <p className="mt-1">{sentence.text}</p>
                  <p>{sentence.translation}</p>
                </details>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button variant="outline" size="sm" onClick={loadSentence}>
              New sentence
            </Button>
          </div>
        ) : (
          <p className="text-sm text-destructive">Could not load a sentence.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
