import { cn } from "cn";

/** Native audio player for a lesson's pronunciation / listening track. */
export function AudioButton({
  src,
  className,
}: {
  src: string;
  className?: string;
}) {
  // biome-ignore lint/a11y/useMediaCaption: pronunciation-only audio has no transcript
  return <audio controls src={src} className={cn("w-full", className)} />;
}
