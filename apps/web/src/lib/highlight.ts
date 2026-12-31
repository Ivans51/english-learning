export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Splits `text` around case-insensitive occurrences of `target`.
 * Returns plain text segments (never HTML) so React escapes every piece as
 * text. A blank or missing target yields a single non-matching segment.
 */
export function splitHighlightedText(
  text: string,
  target: string,
): HighlightSegment[] {
  if (!text) return [];
  const needle = target.trim();
  if (!needle) return [{ text, match: false }];

  const haystack = text.toLowerCase();
  const loweredNeedle = needle.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const index = haystack.indexOf(loweredNeedle, cursor);
    if (index === -1) {
      segments.push({ text: text.slice(cursor), match: false });
      break;
    }
    if (index > cursor) {
      segments.push({ text: text.slice(cursor, index), match: false });
    }
    segments.push({
      text: text.slice(index, index + needle.length),
      match: true,
    });
    cursor = index + needle.length;
  }

  return segments;
}
