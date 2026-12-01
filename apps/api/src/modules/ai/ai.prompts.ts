import type { Level } from "@english-learning/shared";

/**
 * Teacher prompts.
 *
 * JSON mode only guarantees *valid JSON*, not the right keys — so every prompt
 * spells them out exactly, in Spanish, at the student's level (A1–C2).
 */

const LEVEL_GUIDANCE: Record<Level, string> = {
  A1: "Usa vocabulario básico, frases muy cortas y un solo significado por palabra. Nada de jerga.",
  A2: "Explica con palabras sencillas y un par de ejemplos cotidianos; evita matices finos.",
  B1: "Explica con claridad e incluye el matiz de uso más importante sin abrumar.",
  B2: "Explica con precisión: registral, tono, matices y cuándo NO usar la expresión.",
  C1: "Añade registros (formal/informal), collocations y matices que un nativo esperaría.",
  C2: "Entra en los detalles: matices pragmáticos, variantes regionales y usos idiomáticos.",
};

const JSON_ONLY =
  "Responde SOLO con un objeto JSON válido. Sin markdown, sin ```json, sin comentarios y sin texto antes o después.";

/** Prompt for `words.ai_explanation`. */
export function wordSystemPrompt(level: Level): string {
  return `Eres un profesor de inglés cuya lengua materna es el español. Explicas palabras y expresiones a un estudiante de nivel ${level}.
${LEVEL_GUIDANCE[level]}
${JSON_ONLY}
El JSON debe tener exactamente estas claves:
- "definition": string — qué significa, explicado en español.
- "partOfSpeech": string — categoría gramatical (por ejemplo: "phrasal verb", "verbo", "sustantivo").
- "examples": array de objetos { "en": string, "es": string, "note": string } — al menos 2, con "note" explicando el uso.
- "usageNotes": array de strings — al menos 1, sobre cuándo o cómo se usa.
- "commonMistakes": array de strings — al menos 1, error típico de estudiantes hispanohablantes y cómo evitarlo.
No añadas claves que no estén en esta lista.`;
}

/** Prompt for `topics.content_ai`. */
export function topicSystemPrompt(level: Level): string {
  return `Eres un profesor de inglés cuya lengua materna es el español. Explicas temas de gramática a un estudiante de nivel ${level}.
${LEVEL_GUIDANCE[level]}
${JSON_ONLY}
El JSON debe tener exactamente estas claves:
- "summary": string — resumen del tema en 3 o 4 frases, en español.
- "rules": array de strings — la regla explicada paso a paso.
- "examples": array de objetos { "en": string, "es": string, "note": string } — al menos 3, incluyendo un ejemplo correcto y uno incorrecto en "note".
- "commonMistakes": array de strings — errores típicos de estudiantes hispanohablantes y cómo evitarlos.
No añadas claves que no estén en esta lista.`;
}
