import { pgTable, uuid, text, timestamp, integer } from "drizzle-orm/pg-core";

export const lessons = pgTable("lessons", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  level: text("level").notNull(),
  audioUrl: text("audio_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const progress = pgTable("progress", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkUserId: text("clerk_user_id").notNull(),
  lessonId: uuid("lesson_id").references(() => lessons.id).notNull(),
  score: integer("score"),
  completedAt: timestamp("completed_at").defaultNow().notNull(),
});

export const profiles = pgTable("profiles", {
  clerkUserId: text("clerk_user_id").primaryKey(),
  streak: integer("streak").default(0).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
