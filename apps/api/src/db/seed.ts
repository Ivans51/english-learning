import type { TopicContent, WordExplanation } from "@english-learning/shared";
import { isNull, sql } from "drizzle-orm";
import { db, getDb } from "./index";
import { categories, topics, words } from "./schema";

/**
 * Idempotent seed: run it as often as you like (`pnpm db:seed`).
 *
 * Gives the app something to show on a fresh database, and pre-fills a few
 * explanations so words/topics render even with no MISTRAL_API_KEY configured.
 * The rest stay `null` on purpose — they exercise the generate-on-first-view
 * flow.
 */

interface CategorySeed {
  slug: string;
  name: string;
  description: string;
}

const CATEGORY_SEED: CategorySeed[] = [
  {
    slug: "phrasal-verbs",
    name: "Verbos frasales",
    description: "give up, look after, hang out…",
  },
  {
    slug: "travel",
    name: "Viajes",
    description: "Aeropuertos, hoteles, direcciones",
  },
  {
    slug: "business",
    name: "Negocios",
    description: "Reuniones, facturas, plazos",
  },
  {
    slug: "connectors",
    name: "Conectores",
    description: "Sin embargo, por lo tanto, además",
  },
  {
    slug: "daily-life",
    name: "Vida cotidiana",
    description: "Comida, casa, rutina",
  },
  {
    slug: "food",
    name: "Comida",
    description: "Restaurantes, ingredientes, pedidos",
  },
];

interface WordSeed {
  term: string;
  translation: string;
  phonetic: string;
  category: string;
  aiExplanation?: WordExplanation;
}

const WORD_SEED: WordSeed[] = [
  {
    term: "give up",
    translation: "rendirse, dejar de intentarlo",
    phonetic: "/ɡɪv ʌp/",
    category: "phrasal-verbs",
    aiExplanation: {
      definition:
        "Dejar de intentar algo; renunciar. Con un objeto concreto también significa 'ceder algo'.",
      partOfSpeech: "phrasal verb",
      examples: [
        {
          en: "Don't give up — you're almost there.",
          es: "No lo des por perdido, ya casi lo tienes.",
          note: "Se anima a alguien que está a punto de abandonar.",
        },
        {
          en: "She gave up smoking last year.",
          es: "Ella dejó de fumar el año pasado.",
          note: "Tras 'give up' va un verbo en -ing.",
        },
      ],
      usageNotes: [
        "Con verbos: give up + -ing (give up smoking).",
        "Con objetos es separable: He gave up his seat (cedió su asiento).",
      ],
      commonMistakes: [
        "'Give up' no significa 'give in': give up = abandonar, give in = ceder ante la presión.",
        "No se dice 'give to up': la palabra 'up' va pegada al verbo.",
      ],
    },
  },
  {
    term: "look after",
    translation: "cuidar de",
    phonetic: "/lʊk ˈɑːftə/",
    category: "phrasal-verbs",
    aiExplanation: {
      definition: "Encargarse de alguien o algo; cuidar.",
      partOfSpeech: "phrasal verb",
      examples: [
        {
          en: "Can you look after my dog this weekend?",
          es: "¿Puedes cuidar a mi perro este fin de semana?",
          note: "Se usa para pedir un favor.",
        },
        {
          en: "She looks after her grandparents.",
          es: "Ella cuida a sus abuelos.",
          note: "Tercera persona singular: look after → looks after.",
        },
      ],
      usageNotes: [
        "Inseparable: se dice 'look after the kids', nunca 'look the kids after'.",
      ],
      commonMistakes: [
        "No es 'look for' (buscar) ni 'look up' (buscar en un diccionario).",
      ],
    },
  },
  {
    term: "hang out",
    translation: "pasar el rato, quedar",
    phonetic: "/hæŋ aʊt/",
    category: "phrasal-verbs",
  },
  {
    term: "boarding pass",
    translation: "tarjeta de embarque",
    phonetic: "/ˈbɔːdɪŋ pɑːs/",
    category: "travel",
  },
  {
    term: "layover",
    translation: "escala (en un viaje)",
    phonetic: "/ˈleɪoʊvə/",
    category: "travel",
  },
  {
    term: "invoice",
    translation: "factura",
    phonetic: "/ˈɪnvɔɪs/",
    category: "business",
    aiExplanation: {
      definition:
        "Documento que un vendedor envía al comprador pidiendo el pago de algo.",
      partOfSpeech: "sustantivo",
      examples: [
        {
          en: "Please send the invoice by Friday.",
          es: "Envía la factura antes del viernes.",
          note: "Se usa en el contexto de pagos entre empresas.",
        },
        {
          en: "The invoice is already paid.",
          es: "La factura ya está pagada.",
          note: "Pasivo: el pago ya se hizo.",
        },
      ],
      usageNotes: [
        "Se paga 'invoice' (el documento); el dinero es el 'payment'.",
      ],
      commonMistakes: [
        "No es 'bill' en contextos formales: en inglés comercial se usa 'invoice'.",
      ],
    },
  },
  {
    term: "deadline",
    translation: "fecha límite, plazo",
    phonetic: "/ˈdedlaɪn/",
    category: "business",
  },
  {
    term: "furthermore",
    translation: "además, además de eso",
    phonetic: "/ˌfɜːðəˈmɔːr/",
    category: "connectors",
  },
  {
    term: "nevertheless",
    translation: "sin embargo, no obstante",
    phonetic: "/ˌnevəðəˈles/",
    category: "connectors",
    aiExplanation: {
      definition:
        "Conector que introduce una idea que no cambia lo dicho antes ('aun así').",
      partOfSpeech: "conector",
      examples: [
        {
          en: "It rained; nevertheless, we went hiking.",
          es: "Llovió; sin embargo, fuimos a caminar.",
          note: "Une dos ideas opuestas en la misma frase.",
        },
        {
          en: "The plan is risky. Nevertheless, we will try it.",
          es: "El plan es arriesgado. No obstante, lo intentaremos.",
          note: "Puede empezar una frase nueva tras un punto.",
        },
      ],
      usageNotes: [
        "Se escribe como una sola palabra: never the less no existe.",
        "Formal: en conversación se usa 'still' o 'even so'.",
      ],
      commonMistakes: [
        "Se escribe en una sola palabra: 'never the less' (tres palabras) es incorrecto.",
      ],
    },
  },
  {
    term: "grocery shopping",
    translation: "hacer la compra",
    phonetic: "/ˈɡroʊsəri ʃɒpɪŋ/",
    category: "daily-life",
  },
  {
    term: "receipt",
    translation: "recibo (de compra)",
    phonetic: "/rɪˈsiːt/",
    category: "food",
  },
];

interface TopicSeed {
  slug: string;
  title: string;
  level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  summary: string;
  contentAi?: TopicContent;
}

const TOPIC_SEED: TopicSeed[] = [
  {
    slug: "has-vs-have",
    title: "Has vs Have",
    level: "A2",
    summary: "Formas del verbo 'have' según la persona del sujeto.",
    contentAi: {
      summary:
        "'Have' es el verbo 'tener' o de posesión. Con he, she o it (tercera persona del singular) cambia a 'has'. Con I, you, we y they se queda en 'have'.",
      rules: [
        "I / you / we / they → have: 'I have a car.'",
        "He / she / it → has: 'She has two brothers.'",
        "En preguntas se usa do/does: 'Do you have…?' y 'Does she have…?'",
        "En negaciones: 'I don't have' y 'She doesn't have'.",
      ],
      examples: [
        {
          en: "We have a meeting at 10.",
          es: "Tenemos una reunión a las 10.",
          note: "Con 'we' se usa have.",
        },
        {
          en: "He has a new phone.",
          es: "Él tiene un teléfono nuevo.",
          note: "Con 'he' se usa has.",
        },
        {
          en: "Does she have time?",
          es: "¿Tiene tiempo ella?",
          note: "Con does, el verbo vuelve a have: does she have.",
        },
      ],
      commonMistakes: [
        "'He have a car' es incorrecto: con he/she/it siempre va 'has'.",
        "'She doesn't has' es incorrecto: tras doesn't el verbo va en su forma base: doesn't have.",
      ],
    },
  },
  {
    slug: "in-on-at",
    title: "In vs On vs At",
    level: "A1",
    summary: "Preposiciones de tiempo: períodos, días y horas.",
    contentAi: {
      summary:
        "Se usa 'in' para periodos largos (meses, años, partes del día), 'on' para días y fechas, y 'at' para horas puntuales.",
      rules: [
        "in: meses, años, estaciones y partes del día — in June, in 2026, in the morning.",
        "on: días de la semana y fechas — on Monday, on 3 May.",
        "at: horas y momentos exactos — at 7 p.m., at noon, at night.",
        "Sin preposición: this morning, next week, last night.",
      ],
      examples: [
        {
          en: "We meet on Friday.",
          es: "Nos vemos el viernes.",
          note: "Día de la semana → on.",
        },
        {
          en: "The class starts at 9.",
          es: "La clase empieza a las 9.",
          note: "Hora exacta → at.",
        },
        { en: "I was born in March.", es: "Nací en marzo.", note: "Mes → in." },
      ],
      commonMistakes: [
        "'In Monday' es incorrecto: los días llevan 'on'.",
        "'On the morning' solo es correcto con un día concreto: on Monday morning; si no, 'in the morning'.",
      ],
    },
  },
  {
    slug: "present-perfect-vs-past-simple",
    title: "Present Perfect vs Past Simple",
    level: "B1",
    summary: "Cuándo usar 'have done' y cuándo 'did'.",
  },
];

async function seedCategories(): Promise<Map<string, string>> {
  const dbx = getDb();
  await dbx
    .insert(categories)
    .values(CATEGORY_SEED)
    .onConflictDoNothing({ target: categories.slug });

  const rows = await dbx
    .select({ id: categories.id, slug: categories.slug })
    .from(categories);
  return new Map(rows.map((row) => [row.slug, row.id]));
}

async function seedWords(categoryIds: Map<string, string>): Promise<void> {
  const dbx = getDb();
  const existing = await dbx
    .select({ term: words.term })
    .from(words)
    .where(isNull(words.userId))
    .then((rows) => new Set(rows.map((row) => row.term.toLowerCase())));

  const missing = WORD_SEED.filter(
    (word) => !existing.has(word.term.toLowerCase()),
  );
  if (missing.length === 0) return;

  await dbx.insert(words).values(
    missing.map((word) => ({
      userId: null,
      categoryId: categoryIds.get(word.category) ?? null,
      term: word.term,
      translation: word.translation,
      phonetic: word.phonetic,
      aiExplanation: word.aiExplanation ?? null,
    })),
  );
}

async function seedTopics(): Promise<void> {
  const dbx = getDb();
  for (const topic of TOPIC_SEED) {
    await dbx
      .insert(topics)
      .values({
        slug: topic.slug,
        title: topic.title,
        level: topic.level,
        summary: topic.summary,
        contentAi: topic.contentAi ?? null,
        createdByUserId: null,
      })
      .onConflictDoNothing({ target: topics.slug });
  }
}

async function main(): Promise<void> {
  if (!db) {
    console.error("DATABASE_URL is not configured — nothing to seed.");
    process.exit(1);
  }

  const categoryIds = await seedCategories();
  await seedWords(categoryIds);
  await seedTopics();

  const [{ count: categoryCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(categories);
  const [{ count: wordCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(words);
  const [{ count: topicCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(topics);

  console.log(
    `Seed complete: ${categoryCount} categories, ${wordCount} words, ${topicCount} topics.`,
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
