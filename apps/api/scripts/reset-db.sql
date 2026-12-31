-- ============================================================================
-- DESTRUCTIVE DATABASE RESET — DO NOT RUN AUTOMATICALLY
-- ============================================================================
-- This script intentionally erases the entire application schema, including
-- every clean-slate learning table and every legacy domain/infrastructure
-- table, then removes Drizzle's migration journal schema.
--
-- There is deliberately NO package.json script for this file. Never execute it
-- against a shared, production, preview, or development Neon branch unless an
-- operator has explicitly decided to destroy that database's data.
--
-- Intended manual use (only on a disposable database):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/scripts/reset-db.sql
-- ============================================================================

BEGIN;

-- Clean-slate child tables first, then learning_items.
DROP TABLE IF EXISTS "item_reviews" CASCADE;
DROP TABLE IF EXISTS "study_exercises" CASCADE;
DROP TABLE IF EXISTS "item_contexts" CASCADE;
DROP TABLE IF EXISTS "learning_items" CASCADE;

-- Legacy domain tables removed by the clean-slate rebuild.
DROP TABLE IF EXISTS "user_word_explanations" CASCADE;
DROP TABLE IF EXISTS "personal_word_explanations" CASCADE;
DROP TABLE IF EXISTS "user_word_progress" CASCADE;
DROP TABLE IF EXISTS "words" CASCADE;
DROP TABLE IF EXISTS "categories" CASCADE;
DROP TABLE IF EXISTS "personal_topic_explanations" CASCADE;
DROP TABLE IF EXISTS "topics" CASCADE;

-- Infrastructure tables.
DROP TABLE IF EXISTS "ai_usage_logs" CASCADE;
DROP TABLE IF EXISTS "ai_providers" CASCADE;
DROP TABLE IF EXISTS "users" CASCADE;

-- Drizzle migration journal/snapshot bookkeeping.
DROP SCHEMA IF EXISTS "drizzle" CASCADE;

COMMIT;
