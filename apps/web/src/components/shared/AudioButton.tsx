import { cn } from "cn";

/** Native audio player for a lesson's pronunciation / listening track. */
export function AudioButton({ src, className }: { src: string; className?: string }) {
  return <audio controls src={src} className={cn("w-full", className)} />;
}
