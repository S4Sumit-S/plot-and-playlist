CREATE TABLE "post_titles" (
	"post_id" text NOT NULL,
	"title_id" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "post_titles_post_id_title_id_pk" PRIMARY KEY("post_id","title_id")
);
--> statement-breakpoint
ALTER TABLE "post_titles" ADD CONSTRAINT "post_titles_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_titles" ADD CONSTRAINT "post_titles_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_titles_title_idx" ON "post_titles" USING btree ("title_id");--> statement-breakpoint
-- Posts made before this update keep their one linked title.
INSERT INTO "post_titles" ("post_id", "title_id", "position")
SELECT "id", "title_id", 0 FROM "posts" WHERE "title_id" IS NOT NULL
ON CONFLICT DO NOTHING;
