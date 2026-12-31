import { tokenizeExerciseText } from "../study.helpers";

/** Renders prompt/stem text safely, highlighting `___` blanks and `{{term}}`. */
export function TokenizedText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const tokens = tokenizeExerciseText(text);
  return (
    <span className={className}>
      {tokens.map((token, index) => {
        if (token.type === "blank") {
          return (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: static text tokens
              key={`${index}-blank`}
              className="mx-1 inline-block min-w-16 border-b-2 border-primary align-baseline"
            >
              &nbsp;
            </span>
          );
        }
        if (token.type === "term") {
          return (
            <mark
              // biome-ignore lint/suspicious/noArrayIndexKey: static text tokens
              key={`${index}-term`}
              className="rounded bg-primary/10 px-1 font-semibold text-primary"
            >
              {token.value}
            </mark>
          );
        }
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: static text tokens
          <span key={`${index}-text`}>{token.value}</span>
        );
      })}
    </span>
  );
}
