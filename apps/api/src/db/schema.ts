import type {
  CheckType,
  TopicContent,
  WordExplanation,
} from "@english-learning/shared";
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ─── Users ───────────────────────────────────────────────────────────────────
// Clerk owns login, sessions and JWTs — this table only stores the profile
// Clerk doesn't have (level, native language, daily goal). Replaces `profiles`.

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkId: text("clerk_id").notNull().unique(),
  displayName: text("display_name").notNull().default(""),
  englishLevel: text("english_level").notNull().default("A1"),
  nativeLanguage: text("native_language").notNull().default("es"),
  dailyGoalWords: integer("daily_goal_words").notNull().default(10),
  streak: integer("streak").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ─── Categories ──────────────────────────────────────────────────────────────

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  icon: text("icon"),
  sortOrder: integer("sort_order").notNull().default(0),
});

// ─── Words ───────────────────────────────────────────────────────────────────
// `user_id` NULL = official catalog word (everyone sees it); a UUID = a word a
// student registered (only they see it).

export const words = pgTable(
  "words",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id),
    categoryId: uuid("category_id").references(() => categories.id),
    term: text("term").notNull(),
    translation: text("translation"),
    phonetic: text("phonetic"),
    audioUrl: text("audio_url"),
    /** CEFR level A1..C2, optional. */
    level: text("level"),
    /** Curated display order within the catalog. */
    sortOrder: integer("sort_order").notNull().default(0),
    /**
     * Owner-only cache for private words; legacy official values have no
     * trusted provenance.
     */
    aiExplanation: jsonb("ai_explanation").$type<WordExplanation | null>(),
    sharedExplanation: jsonb("shared_explanation").$type<WordExplanation>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("words_global_category_term_unique")
      .on(table.categoryId, table.term)
      .where(sql`${table.userId} IS NULL`),
  ],
);

// Generated explanations for official words are visible only to the requester.
export const userWordExplanations = pgTable(
  "user_word_explanations",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    wordId: uuid("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    explanation: jsonb("explanation").$type<WordExplanation>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.wordId] })],
);

// ─── Per-student word state ──────────────────────────────────────────────────
// Two students can hold different states for the same global word.

export const userWordProgress = pgTable(
  "user_word_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    wordId: uuid("word_id")
      .notNull()
      .references(() => words.id),
    status: text("status").notNull().default("new"), // new | learning | mastered
    timesReviewed: integer("times_reviewed").notNull().default(0),
    isFavorite: boolean("is_favorite").notNull().default(false),
    lastReviewedAt: timestamp("last_reviewed_at"),
    /** 0..100, +25 per distinct check type passed (PER-107). */
    masteryScore: integer("mastery_score").notNull().default(0),
    /** Check types already credited, so a repeat never double-counts. */
    checksPassed: jsonb("checks_passed")
      .$type<CheckType[]>()
      .notNull()
      .default([]),
  },
  (table) => [
    uniqueIndex("user_word_progress_user_word_unique").on(
      table.userId,
      table.wordId,
    ),
  ],
);

// ─── Grammar topics ──────────────────────────────────────────────────────────

export const topics = pgTable("topics", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  level: text("level").notNull().default("A1"),
  summary: text("summary"),
  /** Legacy cache retained for migration compatibility; do not serve. */
  contentAi: jsonb("content_ai").$type<TopicContent | null>(),
  sharedExplanation: jsonb("shared_explanation").$type<TopicContent>(),
  /** NULL = official topic; set when a student asks for a topic of their own. */
  createdByUserId: uuid("created_by_user_id").references(() => users.id),
});

// Personal provider output for catalog entries must never be read by other users.
export const personalWordExplanations = pgTable(
  "personal_word_explanations",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    wordId: uuid("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    content: jsonb("content").$type<WordExplanation>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.wordId, table.userId] })],
);

export const personalTopicExplanations = pgTable(
  "personal_topic_explanations",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    content: jsonb("content").$type<TopicContent>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.topicId, table.userId] })],
);

// ─── AI providers (per-user OpenAI-compatible endpoints) ─────────────────────

export const aiProviders = pgTable("ai_providers", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  baseUrl: text("base_url").notNull(),
  /** Stored server-side; never returned to the client. */
  apiKey: text("api_key").notNull(),
  model: text("model").notNull(),
  /** Exactly one row per user is active at a time (the one used for AI). */
  isActive: boolean("is_active").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// ─── AI usage (free-tier guard) ──────────────────────────────────────────────

export const aiUsageLogs = pgTable("ai_usage_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  action: text("action").notNull(), // word | topic
  model: text("model").notNull(),
  tokensUsed: integer("tokens_used"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ─── Relations (lets services use db.query.* with joins) ─────────────────────

export const usersRelations = relations(users, ({ many }) => ({
  words: many(words),
  wordProgress: many(userWordProgress),
  topics: many(topics),
  aiUsageLogs: many(aiUsageLogs),
  aiProviders: many(aiProviders),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  words: many(words),
}));

export const wordsRelations = relations(words, ({ one, many }) => ({
  owner: one(users, { fields: [words.userId], references: [users.id] }),
  category: one(categories, {
    fields: [words.categoryId],
    references: [categories.id],
  }),
  progress: many(userWordProgress),
}));

export const userWordProgressRelations = relations(
  userWordProgress,
  ({ one }) => ({
    user: one(users, {
      fields: [userWordProgress.userId],
      references: [users.id],
    }),
    word: one(words, {
      fields: [userWordProgress.wordId],
      references: [words.id],
    }),
  }),
);

export const topicsRelations = relations(topics, ({ one }) => ({
  creator: one(users, {
    fields: [topics.createdByUserId],
    references: [users.id],
  }),
}));

export const aiUsageLogsRelations = relations(aiUsageLogs, ({ one }) => ({
  user: one(users, { fields: [aiUsageLogs.userId], references: [users.id] }),
}));

export const aiProvidersRelations = relations(aiProviders, ({ one }) => ({
  user: one(users, { fields: [aiProviders.userId], references: [users.id] }),
}));
