CREATE TABLE "ai_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"base_url" text NOT NULL,
	"api_key" text NOT NULL,
	"model" text NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"action" text NOT NULL,
	"model" text NOT NULL,
	"tokens_used" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_contexts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"sentence" text NOT NULL,
	"translation" text,
	"target_surface" text NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_contexts_source_check" CHECK ("item_contexts"."source" in ('analyzer', 'discovery', 'manual'))
);
--> statement-breakpoint
CREATE TABLE "item_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"exercise_id" uuid,
	"rating" text NOT NULL,
	"is_correct" boolean NOT NULL,
	"exercise_kind" text NOT NULL,
	"previous_interval_days" integer NOT NULL,
	"new_interval_days" integer NOT NULL,
	"previous_ease" real NOT NULL,
	"new_ease" real NOT NULL,
	"previous_mastery" integer NOT NULL,
	"new_mastery" integer NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_reviews_rating_check" CHECK ("item_reviews"."rating" in ('again', 'hard', 'good', 'easy')),
	CONSTRAINT "item_reviews_exercise_kind_check" CHECK ("item_reviews"."exercise_kind" in ('cloze', 'multiple_choice', 'short_answer')),
	CONSTRAINT "item_reviews_previous_mastery_check" CHECK ("item_reviews"."previous_mastery" between 0 and 5),
	CONSTRAINT "item_reviews_new_mastery_check" CHECK ("item_reviews"."new_mastery" between 0 and 5)
);
--> statement-breakpoint
CREATE TABLE "learning_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"term" text NOT NULL,
	"normalized_term" text NOT NULL,
	"translation" text NOT NULL,
	"phonetic" text,
	"type" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source" text NOT NULL,
	"next_review_at" timestamp with time zone DEFAULT now() NOT NULL,
	"interval_days" integer DEFAULT 0 NOT NULL,
	"ease_factor" real DEFAULT 2.5 NOT NULL,
	"mastery_level" integer DEFAULT 0 NOT NULL,
	"lapse_count" integer DEFAULT 0 NOT NULL,
	"last_review_result" text,
	"times_reviewed" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_items_type_check" CHECK ("learning_items"."type" in ('VOCAB', 'PHRASAL_VERB', 'IDIOM', 'COLLOCATION', 'SLANG', 'REDUCTION', 'CONTRACTION', 'FALSE_FRIEND', 'TAG_QUESTION', 'COMPOUND_OR_BLEND')),
	CONSTRAINT "learning_items_source_check" CHECK ("learning_items"."source" in ('analyzer', 'discovery', 'manual')),
	CONSTRAINT "learning_items_interval_days_check" CHECK ("learning_items"."interval_days" >= 0),
	CONSTRAINT "learning_items_ease_factor_check" CHECK ("learning_items"."ease_factor" between 1.3::real and 3.0::real),
	CONSTRAINT "learning_items_mastery_level_check" CHECK ("learning_items"."mastery_level" between 0 and 5),
	CONSTRAINT "learning_items_lapse_count_check" CHECK ("learning_items"."lapse_count" >= 0),
	CONSTRAINT "learning_items_last_review_result_check" CHECK ("learning_items"."last_review_result" in ('again', 'hard', 'good', 'easy')),
	CONSTRAINT "learning_items_times_reviewed_check" CHECK ("learning_items"."times_reviewed" >= 0)
);
--> statement-breakpoint
CREATE TABLE "study_exercises" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"kind" text NOT NULL,
	"format" text NOT NULL,
	"prompt" jsonb NOT NULL,
	"answer_key" jsonb NOT NULL,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '30 minutes' NOT NULL,
	"answered_at" timestamp with time zone,
	"is_correct" boolean,
	"rating" text,
	CONSTRAINT "study_exercises_status_check" CHECK ("study_exercises"."status" in ('pending', 'answered', 'superseded', 'expired')),
	CONSTRAINT "study_exercises_kind_check" CHECK ("study_exercises"."kind" in ('cloze', 'multiple_choice', 'short_answer')),
	CONSTRAINT "study_exercises_format_check" CHECK ("study_exercises"."format" in ('collocation_cloze', 'idiom_figurative_vs_literal', 'false_friend_trap', 'reduction_register_choice', 'phrasal_verb_replace', 'contextual_recall')),
	CONSTRAINT "study_exercises_rating_check" CHECK ("study_exercises"."rating" in ('again', 'hard', 'good', 'easy'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_id" text NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"english_level" text DEFAULT 'A1' NOT NULL,
	"native_language" text DEFAULT 'es' NOT NULL,
	"daily_review_limit" integer DEFAULT 10 NOT NULL,
	"streak" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_clerk_id_unique" UNIQUE("clerk_id"),
	CONSTRAINT "users_daily_review_limit_check" CHECK ("users"."daily_review_limit" between 5 and 20)
);
--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage_logs" ADD CONSTRAINT "ai_usage_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_contexts" ADD CONSTRAINT "item_contexts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_contexts" ADD CONSTRAINT "item_contexts_item_id_learning_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."learning_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_reviews" ADD CONSTRAINT "item_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_reviews" ADD CONSTRAINT "item_reviews_item_id_learning_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."learning_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_reviews" ADD CONSTRAINT "item_reviews_exercise_id_study_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."study_exercises"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_items" ADD CONSTRAINT "learning_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_exercises" ADD CONSTRAINT "study_exercises_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_exercises" ADD CONSTRAINT "study_exercises_item_id_learning_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."learning_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "item_contexts_user_item_sentence_unique" ON "item_contexts" USING btree ("user_id","item_id",regexp_replace(translate(lower(btrim(normalize("sentence", NFKC))), '’‘‛′`´', ''''), '\s+', ' ', 'g'));--> statement-breakpoint
CREATE INDEX "item_contexts_user_item_created_idx" ON "item_contexts" USING btree ("user_id","item_id","created_at");--> statement-breakpoint
CREATE INDEX "item_reviews_user_reviewed_idx" ON "item_reviews" USING btree ("user_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "item_reviews_user_item_reviewed_idx" ON "item_reviews" USING btree ("user_id","item_id","reviewed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "learning_items_user_normalized_type_unique" ON "learning_items" USING btree ("user_id","normalized_term","type");--> statement-breakpoint
CREATE INDEX "learning_items_due_queue_idx" ON "learning_items" USING btree ("user_id","next_review_at") WHERE "learning_items"."archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "learning_items_vault_filter_idx" ON "learning_items" USING btree ("user_id","archived_at","type","mastery_level");--> statement-breakpoint
CREATE UNIQUE INDEX "study_exercises_one_pending_per_item_unique" ON "study_exercises" USING btree ("user_id","item_id") WHERE "study_exercises"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "study_exercises_user_expires_idx" ON "study_exercises" USING btree ("user_id","expires_at");