import {
  type LinguisticType,
  STUDY_TYPE_FORMAT_MAP,
  type StudyExerciseFormat,
  type StudyExerciseKind,
  type StudyExerciseModelOutput,
} from "@english-learning/shared";

const JSON_CONTRACT = `{
  "kind": "cloze" | "multiple_choice" | "short_answer",
  "prompt": "instrucción breve para el estudiante",
  "stem": "oración o consigna del ejercicio",
  "options": [{ "id": "A", "text": "..." }, { "id": "B", "text": "..." }],
  "correctOptionId": "A",
  "acceptedAnswers": ["..."],
  "explanation": "explicación breve en español"
}`;

const FORMAT_RULES: Record<StudyExerciseFormat, string[]> = {
  collocation_cloze: [
    "- kind obligatorio: cloze.",
    "- stem debe ser una oración natural en inglés con exactamente un marcador ___ (tres guiones bajos) en el lugar de la colocación.",
    "- options debe tener entre 2 y 4 colocaciones; solo una encaja naturalmente.",
    "- correctOptionId debe apuntar a una de las opciones.",
  ],
  idiom_figurative_vs_literal: [
    "- kind obligatorio: multiple_choice.",
    "- stem debe presentar un escenario corto y natural en inglés donde se use el modismo.",
    "- options debe distinguir el significado figurado correcto de interpretaciones literales o distractores plausibles.",
  ],
  false_friend_trap: [
    "- kind obligatorio: multiple_choice.",
    '- stem debe incluir literalmente el marcador {{term}} para señalar el falso amigo, por ejemplo: "The word {{term}} does not mean ...".',
    "- options debe incluir la traducción real como respuesta correcta y al menos un distractor que sea la trampa típica del hispanohablante.",
  ],
  reduction_register_choice: [
    "- kind obligatorio: multiple_choice.",
    "- stem debe contrastar la forma formal con la forma casual/hablada (reduction) en una situación cotidiana.",
    "- options debe incluir la forma hablada correcta y distractores de registro incorrecto.",
  ],
  phrasal_verb_replace: [
    "- kind obligatorio: short_answer.",
    "- stem debe pedir reemplazar un verbo o expresión formal por el phrasal verb en inglés.",
    "- acceptedAnswers debe incluir entre 1 y 6 respuestas cortas aceptadas (la forma base del phrasal verb y variantes válidas).",
    "- No incluyas options.",
  ],
  contextual_recall: [
    "- kind permitido: multiple_choice o short_answer.",
    "- stem debe pedir recordar o usar el término en un contexto breve y claro en inglés.",
    "- Si usas multiple_choice incluye options (2 a 4) y correctOptionId; si usas short_answer incluye acceptedAnswers (1 a 6) y no incluyas options.",
  ],
};

const TYPE_HINTS: Record<LinguisticType, string> = {
  VOCAB:
    "Vocabulario general: prioriza recordar el significado o uso del término.",
  PHRASAL_VERB:
    "Verbo frasal: el estudiante debe reemplazar una forma formal por el phrasal verb.",
  IDIOM: "Modismo: contrasta el significado figurado con el literal.",
  COLLOCATION:
    "Colocación: práctica de combinaciones naturales con hueco cloze.",
  SLANG: "Jerga: registro informal y significado en contexto.",
  REDUCTION:
    "Reducción: contraste de registro formal frente a la forma hablada relajada.",
  CONTRACTION: "Contracción: forma abreviada en contexto cotidiano.",
  FALSE_FRIEND: "Falso amigo: trampa de significado entre español e inglés.",
  TAG_QUESTION: "Pregunta de confirmación: uso y polaridad en contexto.",
  COMPOUND_OR_BLEND: "Compuesto o mezcla: formación y significado del término.",
};

export interface StudyExercisePromptInput {
  term: string;
  translation: string;
  type: LinguisticType;
  metadata: Record<string, unknown>;
  context: {
    sentence: string;
    translation: string | null;
    targetSurface: string;
  } | null;
}

export function buildStudyExercisePrompt(
  item: StudyExercisePromptInput,
  kinds: StudyExerciseKind[],
): { system: string; user: string } {
  const { format } = STUDY_TYPE_FORMAT_MAP[item.type];
  const allowedKinds =
    kinds.length === 1
      ? `kind obligatorio: ${kinds[0]}.`
      : `kind permitido: ${kinds.join(" o ")}.`;
  const rules = [allowedKinds, ...FORMAT_RULES[format]];

  const system = [
    "Eres un profesor de inglés que crea ejercicios SRS breves para estudiantes hispanohablantes.",
    "Genera exactamente un ejercicio del tipo lingüístico y formato solicitados y responde SOLO con JSON válido, sin markdown, sin texto extra y usando exactamente una de estas formas:",
    JSON_CONTRACT,
    "Reglas obligatorias:",
    `- Tipo lingüístico del ítem: ${item.type}.`,
    `- Formato del ejercicio: ${format}.`,
    ...rules,
    `- Guía del tipo: ${TYPE_HINTS[item.type]}`,
    "- prompt: instrucción breve en español (o inglés sencillo si el ejercicio lo requiere) que diga qué hacer.",
    "- stem: oración o consigna en inglés natural, sin etiquetas HTML.",
    "- explanation: explicación breve y clara en español; sin HTML.",
    "- Respeta exactamente las claves del contrato para el kind elegido (no agregues correctOptionId/acceptedAnswers si no corresponden).",
    "- No agregues claves fuera del contrato JSON ni texto fuera del objeto JSON.",
  ].join("\n");

  const metadataEntries = Object.entries(item.metadata)
    .filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    )
    .map(([key, value]) =>
      Array.isArray(value)
        ? `${key}: ${value.join(", ")}`
        : `${key}: ${String(value)}`,
    );

  const contextBlock = item.context
    ? [
        `Oración de contexto guardada: ${item.context.sentence}`,
        item.context.translation
          ? `Traducción del contexto: ${item.context.translation}`
          : "Traducción del contexto: no disponible",
        `Forma objetivo en el contexto: ${item.context.targetSurface}`,
      ]
    : ["El ítem no tiene contexto guardado; crea un contexto natural."];

  const user = [
    `Ítem a practicar: ${item.term}`,
    `Traducción: ${item.translation}`,
    `Tipo lingüístico: ${item.type}`,
    `Formato: ${format}`,
    `Kind: ${kinds.join(" o ")}`,
    metadataEntries.length > 0
      ? `Metadatos: ${metadataEntries.join("; ")}`
      : "Metadatos: no disponibles",
    ...contextBlock,
    "Genera el ejercicio ahora.",
  ].join("\n");

  return { system, user };
}
