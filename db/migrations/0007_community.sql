-- Polls were not in use before this phase; clear any stray votes so the new column can be required.
DELETE FROM "poll_votes";--> statement-breakpoint
ALTER TABLE "poll_options" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "poll_votes" ADD COLUMN "poll_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_poll_id_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comments_author_idx" ON "comments" USING btree ("author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "poll_votes_one_uq" ON "poll_votes" USING btree ("user_id","poll_id");--> statement-breakpoint
CREATE INDEX "reports_target_idx" ON "reports" USING btree ("target_type","target_id");--> statement-breakpoint
-- Starter clubs. Clubs made by the original setup script get their descriptions filled in.
INSERT INTO "communities" ("id", "slug", "name", "description", "icon", "background") VALUES
  ('club_book_club', 'book-club', 'Book Club', 'For everyone who always has a book on the go: what you’re reading, loving and abandoning.', 'book', 'linear-gradient(135deg,#c86a2a,#5a1a0a)'),
  ('club_movie_buffs', 'movie-buffs', 'Movie Buffs', 'New releases, old classics and the films everyone should see once.', 'film', 'linear-gradient(135deg,#8a3a1a,#2a0c08)'),
  ('club_series_squad', 'series-squad', 'Series Squad', 'Binges, slow burns and finales that broke us.', 'tv', 'linear-gradient(135deg,#5a2a2a,#1a0a0a)'),
  ('club_rom_com_addicts', 'rom-com-addicts', 'Rom-Com Addicts', 'Meet-cutes, slow burns and happily-ever-afters, on the page and on screen.', 'heart', 'linear-gradient(135deg,#e2405a,#8a0a2a)'),
  ('club_thriller_mystery', 'thriller-mystery', 'Thriller & Mystery', 'Twists, red herrings and the endings nobody saw coming.', 'finger', 'linear-gradient(135deg,#1a2a3a,#05080c)'),
  ('club_fantasy_realm', 'fantasy-realm', 'Fantasy Realm', 'Dragons, magic systems and maps at the front of the book.', 'sparkle', 'linear-gradient(135deg,#6b4fc8,#1a1040)'),
  ('club_sci_fi_society', 'sci-fi-society', 'Sci-Fi Society', 'Space operas, near futures and big ideas.', 'planet', 'linear-gradient(135deg,#0f7f92,#03202a)'),
  ('club_desi_cinema_club', 'desi-cinema-club', 'Desi Cinema Club', 'Hindi, Tamil, Telugu, Malayalam, Bengali and more: films and shows from across India.', 'popcorn', 'linear-gradient(135deg,#e0782a,#7a1a10)'),
  ('club_horror_nights', 'horror-nights', 'Horror Nights', 'Lights off. Ghosts, slashers and stories that keep you up.', 'ghost', 'linear-gradient(135deg,#3a3a3a,#0a0a0a)'),
  ('club_non_fiction_nook', 'non-fiction-nook', 'Non-Fiction Nook', 'Biographies, history, science and ideas worth talking about.', 'brain', 'linear-gradient(135deg,#2f6f68,#0f2f2a)')
ON CONFLICT ("slug") DO UPDATE SET
  "description" = COALESCE("communities"."description", EXCLUDED."description"),
  "background" = COALESCE("communities"."background", EXCLUDED."background"),
  "icon" = COALESCE("communities"."icon", EXCLUDED."icon");