import type { AnalyzerRequest } from "@english-learning/shared";

const JSON_CONTRACT = `{
  "detectedSource": "en" | "es",
  "translations": ["..."],
  "phonetic": "..." | null,
  "partOfSpeech": "..." | null,
  "expressions": [
    {
      "term": "...",
      "type": "VOCAB" | "PHRASAL_VERB" | "IDIOM" | "COLLOCATION" | "SLANG" | "REDUCTION" | "CONTRACTION" | "FALSE_FRIEND" | "TAG_QUESTION" | "COMPOUND_OR_BLEND",
      "translation": "...",
      "context": {
        "sentence": "...",
        "translation": "..." | null,
        "targetSurface": "..."
      },
      "metadata": {}
    }
  ]
}`;

const METADATA_CONTRACT = `metadata debe ser un objeto JSON estricto con SOLO claves permitidas: register, partOfSpeech, pronunciation, literalMeaning, figurativeMeaning, fullForm, baseVerb, formalEquivalent, separable (boolean), pattern, trapMeaning, actualMeaning, components (array de 2 a 4 strings), formation, anchorAuxiliary, polarity, notes. Campos requeridos según type:
- VOCAB: partOfSpeech
- PHRASAL_VERB: baseVerb
- IDIOM: literalMeaning y figurativeMeaning
- COLLOCATION: pattern
- SLANG: register
- REDUCTION: fullForm
- CONTRACTION: fullForm
- FALSE_FRIEND: trapMeaning y actualMeaning
- TAG_QUESTION: anchorAuxiliary y polarity
- COMPOUND_OR_BLEND: components y formation`;

function buildSystemPrompt(): string {
  return [
    "Eres un analizador lingüístico para estudiantes hispanohablantes de inglés.",
    "Analiza el texto del usuario y responde SOLO con JSON válido, sin markdown, sin texto extra y usando exactamente esta forma:",
    JSON_CONTRACT,
    "Reglas obligatorias:",
    '- detectedSource: idioma detectado del texto de entrada, "en" o "es".',
    "- translations: entre 1 y 3 traducciones naturales en el idioma destino solicitado.",
    "- phonetic: transcripción IPA del término o frase principal en inglés, o null si no aplica.",
    "- partOfSpeech: categoría gramatical principal en inglés (por ejemplo noun, verb, adjective), o null si no aplica.",
    "- expressions: entre 0 y 8 expresiones o palabras relevantes del texto.",
    "- Cada expresión debe tener term, type, translation, context y metadata.",
    "- expression.translation: significado conciso en español (siempre en español, aunque el idioma destino sea inglés).",
    "- context.sentence: una oración auténtica y natural en el idioma del texto analizado; si es inglés, debe contener la expresión usada de forma real.",
    "- context.targetSurface: la forma exacta (superficie) de la expresión tal como aparece en context.sentence. Debe aparecer en la oración (se toleran mayúsculas, apóstrofos y espacios).",
    "- context.translation: traducción natural al español de context.sentence, o null si la oración ya está en español.",
    "- No repitas expresiones con el mismo term normalizado (mayúsculas, apóstrofos y espacios no cuentan).",
    METADATA_CONTRACT,
    "- No agregues claves fuera del contrato JSON ni texto fuera del objeto JSON.",
  ].join("\n");
}

export function buildAnalyzerPrompt(input: AnalyzerRequest): {
  system: string;
  user: string;
} {
  return {
    system: buildSystemPrompt(),
    user: [
      `Idioma origen solicitado: ${input.source}`,
      `Idioma destino: ${input.target}`,
      "Texto a analizar:",
      input.text,
    ].join("\n"),
  };
}
