CREATE TABLE "personal_topic_explanations" (
	"user_id" uuid NOT NULL,
	"topic_id" uuid NOT NULL,
	"content" jsonb NOT NULL,
	CONSTRAINT "personal_topic_explanations_topic_id_user_id_pk" PRIMARY KEY("topic_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "personal_word_explanations" (
	"user_id" uuid NOT NULL,
	"word_id" uuid NOT NULL,
	"content" jsonb NOT NULL,
	CONSTRAINT "personal_word_explanations_word_id_user_id_pk" PRIMARY KEY("word_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "shared_explanation" jsonb;--> statement-breakpoint
ALTER TABLE "words" ADD COLUMN "shared_explanation" jsonb;--> statement-breakpoint
ALTER TABLE "personal_topic_explanations" ADD CONSTRAINT "personal_topic_explanations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_topic_explanations" ADD CONSTRAINT "personal_topic_explanations_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_word_explanations" ADD CONSTRAINT "personal_word_explanations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_word_explanations" ADD CONSTRAINT "personal_word_explanations_word_id_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."words"("id") ON DELETE cascade ON UPDATE no action;