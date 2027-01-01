import { splitHighlightedText } from "@/lib/highlight";

/** Renders text as safe React nodes with `target` emphasized in the accent color. */
export function HighlightedText({
  text,
  target,
  className,
}: {
  text: string;
  target: string;
  className?: string;
}) {
  const segments = splitHighlightedText(text, target);
  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.match ? (
          <mark
            // biome-ignore lint/suspicious/noArrayIndexKey: static text segments
            key={`${index}-match`}
            className="rounded-sm bg-primary/10 px-0.5 font-medium text-primary"
          >
            {segment.text}
          </mark>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: static text segments
          <span key={`${index}-text`}>{segment.text}</span>
        ),
      )}
    </span>
  );
}
