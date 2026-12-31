import type {
  LinguisticMetadata,
  StudyExerciseAnswerKey,
  StudyExercisePrompt,
  StudyExerciseResult,
} from "@english-learning/shared";
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamptz = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

// ─── Users ───────────────────────────────────────────────────────────────────
// Clerk owns login, sessions and JWTs — this table only stores the profile
// Clerk doesn't have (level, native language, daily review limit).

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clerkId: text("clerk_id").notNull().unique(),
    displayName: text("display_name").notNull().default(""),
    englishLevel: text("english_level").notNull().default("A1"),
    nativeLanguage: text("native_language").notNull().default("es"),
    dailyReviewLimit: integer("daily_review_limit").notNull().default(10),
    streak: integer("streak").notNull().default(0),
    createdAt: timestamptz("created_at"),
    updatedAt: timestamptz("updated_at"),
  },
  (table) => [
    check(
      "users_daily_review_limit_check",
      sql`${table.dailyReviewLimit} between 5 and 20`,
    ),
  ],
);

// ─── Learning items (strictly user-owned) ────────────────────────────────────

export const learningItems = pgTable(
  "learning_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    term: text("term").notNull(),
    normalizedTerm: text("normalized_term").notNull(),
    translation: text("translation").notNull(),
    phonetic: text("phonetic"),
    type: text("type").notNull(),
    metadata: jsonb("metadata")
      .$type<LinguisticMetadata>()
      .notNull()
      .default({}),
    source: text("source").notNull(),
    nextReviewAt: timestamp("next_review_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    intervalDays: integer("interval_days").notNull().default(0),
    easeFactor: real("ease_factor").notNull().default(2.5),
    masteryLevel: integer("mastery_level").notNull().default(0),
    lapseCount: integer("lapse_count").notNull().default(0),
    lastReviewResult: text("last_review_result"),
    timesReviewed: integer("times_reviewed").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamptz("created_at"),
    updatedAt: timestamptz("updated_at"),
  },
  (table) => [
    uniqueIndex("learning_items_user_normalized_type_unique").on(
      table.userId,
      table.normalizedTerm,
      table.type,
    ),
    index("learning_items_due_queue_idx")
      .on(table.userId, table.nextReviewAt)
      .where(sql`${table.archivedAt} IS NULL`),
    index("learning_items_vault_filter_idx").on(
      table.userId,
      table.archivedAt,
      table.type,
      table.masteryLevel,
    ),
    check(
      "learning_items_type_check",
      sql`${table.type} in ('VOCAB', 'PHRASAL_VERB', 'IDIOM', 'COLLOCATION', 'SLANG', 'REDUCTION', 'CONTRACTION', 'FALSE_FRIEND', 'TAG_QUESTION', 'COMPOUND_OR_BLEND')`,
    ),
    check(
      "learning_items_source_check",
      sql`${table.source} in ('analyzer', 'discovery', 'manual')`,
    ),
    check(
      "learning_items_interval_days_check",
      sql`${table.intervalDays} >= 0`,
    ),
    check(
      "learning_items_ease_factor_check",
      sql`${table.easeFactor} between 1.3::real and 3.0::real`,
    ),
    check(
      "learning_items_mastery_level_check",
      sql`${table.masteryLevel} between 0 and 5`,
    ),
    check("learning_items_lapse_count_check", sql`${table.lapseCount} >= 0`),
    check(
      "learning_items_last_review_result_check",
      sql`${table.lastReviewResult} in ('again', 'hard', 'good', 'easy')`,
    ),
    check(
      "learning_items_times_reviewed_check",
      sql`${table.timesReviewed} >= 0`,
    ),
  ],
);

// ─── Contextual encounters ───────────────────────────────────────────────────

export const itemContexts = pgTable(
  "item_contexts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => learningItems.id, { onDelete: "cascade" }),
    sentence: text("sentence").notNull(),
    translation: text("translation"),
    targetSurface: text("target_surface").notNull(),
    source: text("source").notNull(),
    createdAt: timestamptz("created_at"),
  },
  (table) => [
    // Mirrors shared `normalizeSentence`: NFKC, curly apostrophes → straight,
    // lowercase, trim, collapse whitespace. The unique expression index makes
    // dedupe a database guarantee rather than an app-only convention.
    uniqueIndex("item_contexts_user_item_sentence_unique").on(
      table.userId,
      table.itemId,
      sql`regexp_replace(translate(lower(btrim(normalize(${table.sentence}, NFKC))), '’‘‛′\`´', ''''), '\\s+', ' ', 'g')`,
    ),
    index("item_contexts_user_item_created_idx").on(
      table.userId,
      table.itemId,
      table.createdAt,
    ),
    check(
      "item_contexts_source_check",
      sql`${table.source} in ('analyzer', 'discovery', 'manual')`,
    ),
  ],
);

// ─── Study exercises ─────────────────────────────────────────────────────────

export const studyExercises = pgTable(
  "study_exercises",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => learningItems.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    kind: text("kind").notNull(),
    format: text("format").notNull(),
    /** Public payload only: prompt/stem/options, never answers. */
    prompt: jsonb("prompt").$type<StudyExercisePrompt>().notNull(),
    answerKey: jsonb("answer_key").$type<StudyExerciseAnswerKey>().notNull(),
    /** Graded result stored for idempotent answer retries. */
    result: jsonb("result").$type<StudyExerciseResult | null>(),
    createdAt: timestamptz("created_at"),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '30 minutes'`),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    isCorrect: boolean("is_correct"),
    rating: text("rating"),
  },
  (table) => [
    uniqueIndex("study_exercises_one_pending_per_item_unique")
      .on(table.userId, table.itemId)
      .where(sql`${table.status} = 'pending'`),
    index("study_exercises_user_expires_idx").on(table.userId, table.expiresAt),
    check(
      "study_exercises_status_check",
      sql`${table.status} in ('pending', 'answered', 'superseded', 'expired')`,
    ),
    check(
      "study_exercises_kind_check",
      sql`${table.kind} in ('cloze', 'multiple_choice', 'short_answer')`,
    ),
    check(
      "study_exercises_format_check",
      sql`${table.format} in ('collocation_cloze', 'idiom_figurative_vs_literal', 'false_friend_trap', 'reduction_register_choice', 'phrasal_verb_replace', 'contextual_recall')`,
    ),
    check(
      "study_exercises_rating_check",
      sql`${table.rating} in ('again', 'hard', 'good', 'easy')`,
    ),
  ],
);

// ─── Review history ──────────────────────────────────────────────────────────

export const itemReviews = pgTable(
  "item_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => learningItems.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id").references(() => studyExercises.id, {
      onDelete: "set null",
    }),
    rating: text("rating").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    exerciseKind: text("exercise_kind").notNull(),
    previousIntervalDays: integer("previous_interval_days").notNull(),
    newIntervalDays: integer("new_interval_days").notNull(),
    previousEase: real("previous_ease").notNull(),
    newEase: real("new_ease").notNull(),
    previousMastery: integer("previous_mastery").notNull(),
    newMastery: integer("new_mastery").notNull(),
    reviewedAt: timestamptz("reviewed_at"),
  },
  (table) => [
    index("item_reviews_user_reviewed_idx").on(table.userId, table.reviewedAt),
    index("item_reviews_user_item_reviewed_idx").on(
      table.userId,
      table.itemId,
      table.reviewedAt,
    ),
    check(
      "item_reviews_rating_check",
      sql`${table.rating} in ('again', 'hard', 'good', 'easy')`,
    ),
    check(
      "item_reviews_exercise_kind_check",
      sql`${table.exerciseKind} in ('cloze', 'multiple_choice', 'short_answer')`,
    ),
    check(
      "item_reviews_previous_mastery_check",
      sql`${table.previousMastery} between 0 and 5`,
    ),
    check(
      "item_reviews_new_mastery_check",
      sql`${table.newMastery} between 0 and 5`,
    ),
  ],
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
  createdAt: timestamptz("created_at"),
  updatedAt: timestamptz("updated_at"),
});

// ─── AI usage (observability) ────────────────────────────────────────────────

export const aiUsageLogs = pgTable("ai_usage_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  action: text("action").notNull(),
  model: text("model").notNull(),
  tokensUsed: integer("tokens_used"),
  createdAt: timestamptz("created_at"),
});

// ─── Relations ───────────────────────────────────────────────────────────────

export const usersRelations = relations(users, ({ many }) => ({
  learningItems: many(learningItems),
  itemContexts: many(itemContexts),
  studyExercises: many(studyExercises),
  itemReviews: many(itemReviews),
  aiUsageLogs: many(aiUsageLogs),
  aiProviders: many(aiProviders),
}));

export const learningItemsRelations = relations(
  learningItems,
  ({ one, many }) => ({
    owner: one(users, {
      fields: [learningItems.userId],
      references: [users.id],
    }),
    contexts: many(itemContexts),
    exercises: many(studyExercises),
    reviews: many(itemReviews),
  }),
);

export const itemContextsRelations = relations(itemContexts, ({ one }) => ({
  user: one(users, {
    fields: [itemContexts.userId],
    references: [users.id],
  }),
  item: one(learningItems, {
    fields: [itemContexts.itemId],
    references: [learningItems.id],
  }),
}));

export const studyExercisesRelations = relations(
  studyExercises,
  ({ one, many }) => ({
    user: one(users, {
      fields: [studyExercises.userId],
      references: [users.id],
    }),
    item: one(learningItems, {
      fields: [studyExercises.itemId],
      references: [learningItems.id],
    }),
    reviews: many(itemReviews),
  }),
);

export const itemReviewsRelations = relations(itemReviews, ({ one }) => ({
  user: one(users, {
    fields: [itemReviews.userId],
    references: [users.id],
  }),
  item: one(learningItems, {
    fields: [itemReviews.itemId],
    references: [learningItems.id],
  }),
  exercise: one(studyExercises, {
    fields: [itemReviews.exerciseId],
    references: [studyExercises.id],
  }),
}));

export const aiUsageLogsRelations = relations(aiUsageLogs, ({ one }) => ({
  user: one(users, { fields: [aiUsageLogs.userId], references: [users.id] }),
}));

export const aiProvidersRelations = relations(aiProviders, ({ one }) => ({
  user: one(users, { fields: [aiProviders.userId], references: [users.id] }),
}));
