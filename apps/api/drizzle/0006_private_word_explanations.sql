CREATE TABLE "user_word_explanations" (
	"user_id" uuid NOT NULL,
	"word_id" uuid NOT NULL,
	"explanation" jsonb NOT NULL,
	CONSTRAINT "user_word_explanations_user_id_word_id_pk" PRIMARY KEY("user_id","word_id")
);
--> statement-breakpoint
ALTER TABLE "user_word_explanations" ADD CONSTRAINT "user_word_explanations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_word_explanations" ADD CONSTRAINT "user_word_explanations_word_id_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."words"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Legacy shared explanations have no provider provenance. Restore only the
-- curated values from phrasal-verbs.json and clear the other official values.
UPDATE "words" AS word
SET "ai_explanation" = (
  SELECT curated.explanation
  FROM "categories" AS category
  CROSS JOIN (VALUES
    ('give up', $curated${"definition":"To stop making an effort; to admit defeat.","partOfSpeech":"phrasal verb","examples":[{"en":"Don't give up — you're almost there.","es":"No te rindas, casi lo logras.","note":"Used to encourage someone not to quit."}],"usageNotes":["Followed by -ing form: give up smoking"],"commonMistakes":["Not to be confused with 'give in' (yield to pressure)"]}$curated$::jsonb),
    ('look after', $curated${"definition":"To be responsible for someone or something; to care for.","partOfSpeech":"phrasal verb","examples":[{"en":"Can you look after my cat this weekend?","es":"¿Puedes cuidar a mi gato este fin de semana?","note":"Used when asking someone to care for something."}],"usageNotes":["Inseparable: always 'look after someone', never 'look someone after'"],"commonMistakes":["Different from 'look for' (search)"]}$curated$::jsonb)
  ) AS curated(term, explanation)
  WHERE category.id = word.category_id
    AND category.slug = 'phrasal-verbs'
    AND curated.term = word.term
)
WHERE word.user_id IS NULL AND word.ai_explanation IS NOT NULL;
