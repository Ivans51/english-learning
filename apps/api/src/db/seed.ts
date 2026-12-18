import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { TopicContent, WordExplanation } from "@english-learning/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, getDb } from "./index";
import { categories, topics, words } from "./schema";

/**
 * Idempotent seed: run it as often as you like (`pnpm db:seed`).
 *
 * Data lives in `./seeds/*.json` so it can be reviewed/edited without touching
 * logic. Categories are upserted (on conflict over slug) and words are inserted
 * with onConflictDoNothing (guarded by the partial unique index on global words).
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const SEEDS = join(HERE, "seeds");

interface CategorySeed {
  slug: string;
  name: string;
  description: string;
  icon: string | null;
  sortOrder: number;
}

interface WordSeed {
  term: string;
  translation: string;
  phonetic: string;
  level: string | null;
  sortOrder: number;
  aiExplanation?: WordExplanation | null;
}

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

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(join(SEEDS, file), "utf8")) as T;
}

async function seedCategories(): Promise<Map<string, string>> {
  const dbx = getDb();
  const categorySeed = readJson<CategorySeed[]>("categories.json");

  for (const category of categorySeed) {
    await dbx
      .insert(categories)
      .values({
        slug: category.slug,
        name: category.name,
        description: category.description,
        icon: category.icon,
        sortOrder: category.sortOrder,
      })
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          name: category.name,
          description: category.description,
          icon: category.icon,
          sortOrder: category.sortOrder,
        },
      });
  }

  const rows = await dbx
    .select({ id: categories.id, slug: categories.slug })
    .from(categories);
  return new Map(rows.map((row) => [row.slug, row.id]));
}

async function seedWords(categoryIds: Map<string, string>): Promise<void> {
  const dbx = getDb();
  const categorySeed = readJson<CategorySeed[]>("categories.json");

  for (const category of categorySeed) {
    const categoryId = categoryIds.get(category.slug);
    if (!categoryId) continue;
    const wordList = readJson<WordSeed[]>(`${category.slug}.json`);
    if (wordList.length === 0) continue;

    await dbx
      .insert(words)
      .values(
        wordList.map((word) => ({
          userId: null,
          categoryId,
          term: word.term,
          translation: word.translation,
          phonetic: word.phonetic,
          level: word.level,
          sortOrder: word.sortOrder,
          sharedExplanation: word.aiExplanation ?? null,
        })),
      )
      .onConflictDoNothing();

    // Restore curated content on databases upgraded from the legacy cache.
    for (const word of wordList) {
      if (!word.aiExplanation) continue;
      await dbx
        .update(words)
        .set({ sharedExplanation: word.aiExplanation })
        .where(
          and(
            isNull(words.userId),
            eq(words.categoryId, categoryId),
            eq(words.term, word.term),
            isNull(words.sharedExplanation),
          ),
        );
    }
  }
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
        sharedExplanation: topic.contentAi ?? null,
        createdByUserId: null,
      })
      .onConflictDoNothing({ target: topics.slug });

    if (topic.contentAi) {
      await dbx
        .update(topics)
        .set({ sharedExplanation: topic.contentAi })
        .where(
          and(
            isNull(topics.createdByUserId),
            eq(topics.slug, topic.slug),
            isNull(topics.sharedExplanation),
          ),
        );
    }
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
