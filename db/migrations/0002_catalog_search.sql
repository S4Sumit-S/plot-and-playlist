ALTER TABLE "titles" ADD COLUMN "source_key" varchar(80);--> statement-breakpoint
CREATE INDEX "titles_title_trgm_idx" ON "titles" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "titles_creator_trgm_idx" ON "titles" USING gin ("creator" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "titles" ADD CONSTRAINT "titles_source_key_unique" UNIQUE("source_key");