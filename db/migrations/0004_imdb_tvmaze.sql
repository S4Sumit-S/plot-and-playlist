ALTER TABLE "titles" ADD COLUMN "imdb_id" varchar(16);--> statement-breakpoint
ALTER TABLE "titles" ADD COLUMN "tvmaze_id" integer;--> statement-breakpoint
ALTER TABLE "titles" ADD COLUMN "imdb_rating" real;