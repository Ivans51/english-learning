import {
  type DiscoveryRequest,
  requiredMetadataKeys,
} from "@english-learning/shared";

const JSON_CONTRACT = `{
  "cards": [
    {
      "term": "...",
      "translation": "...",
      "context": {
        "sentence": "...",
        "translation": "..." | null,
        "targetSurface": "..."
      },
      "metadata": {},
      "hint": "..."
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

function buildSystemPrompt(input: DiscoveryRequest): string {
  const required = requiredMetadataKeys(input.type).join(", ");
  return [
    "Eres un profesor de inglés que crea micro-dosis de descubrimiento variadas y naturales para estudiantes hispanohablantes.",
    "Genera exactamente 5 tarjetas nuevas del tipo lingüístico solicitado y responde SOLO con JSON válido, sin markdown, sin texto extra y usando exactamente esta forma:",
    JSON_CONTRACT,
    "Reglas obligatorias:",
    "- Devuelve exactamente 5 tarjetas, ni más ni menos.",
    `- Todas las tarjetas deben ser del tipo solicitado por el usuario (${input.type}); el tipo no va dentro de la tarjeta.`,
    "- Cada tarjeta debe tener term, translation, context y metadata; hint es opcional.",
    "- term: expresión o palabra en inglés, distinta y única en todas las tarjetas después de normalizar (mayúsculas, apóstrofos y espacios no cuentan).",
    "- translation: significado conciso en español (siempre en español).",
    "- context.sentence: una oración auténtica y natural en inglés donde se use el término de forma real y cotidiana.",
    "- context.targetSurface: la forma exacta (superficie) del término tal como aparece en context.sentence. Debe aparecer en la oración (se toleran mayúsculas, apóstrofos y espacios).",
    "- context.translation: traducción natural al español de context.sentence, o null si la oración ya está en español.",
    `- metadata debe incluir obligatoriamente los campos requeridos para ${input.type}: ${required}.`,
    "- hint: una pista breve y opcional en español que ayude a recordar el término, sin revelar la respuesta de forma trivial.",
    "- No repitas términos que el usuario ya conoce, que ya vio o que aparezcan en la lista de términos prohibidos, ni propongas variantes equivalentes de ellos.",
    "- Prioriza la variedad y el uso real del inglés actual: evita los clichés más repetidos de libro de texto (como «break the ice», «piece of cake» o «give up» genérico) salvo que el tema o el tipo no ofrezcan ninguna otra opción.",
    "- Todas las traducciones, pistas y comparaciones deben estar estrictamente en español para hispanohablantes que comparan inglés y español; nunca uses portugués ni ninguna otra lengua distinta del inglés o el español.",
    '- En FALSE_FRIEND, trapMeaning ("Parece") y actualMeaning ("Significado real") deben comparar únicamente el inglés con el español real de España o Latinoamérica; jamás menciones el portugués ni otro idioma.',
    METADATA_CONTRACT,
    "- No agregues claves fuera del contrato JSON ni texto fuera del objeto JSON.",
  ].join("\n");
}

export function buildDiscoveryPrompt(
  input: DiscoveryRequest,
  avoidTerms: string[],
): {
  system: string;
  user: string;
} {
  const avoidBlock =
    avoidTerms.length > 0
      ? [
          "Términos prohibidos (NO repitas ninguno de esta lista ni variantes equivalentes; elige ideas totalmente distintas):",
          ...avoidTerms.map((term) => `- ${term}`),
        ].join("\n")
      : "No hay términos prohibidos para esta solicitud.";

  return {
    system: buildSystemPrompt(input),
    user: [
      `Tipo lingüístico solicitado: ${input.type}`,
      `Tema de interés: ${input.topic}`,
      avoidBlock,
      "Genera 5 tarjetas nuevas, variadas y naturales, sin usar ningún término prohibido.",
    ].join("\n"),
  };
}
