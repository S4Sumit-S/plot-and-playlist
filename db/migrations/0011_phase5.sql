CREATE TABLE "event_stages" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"label" varchar(120) NOT NULL,
	"opens_at" timestamp NOT NULL
);
--> statement-breakpoint
ALTER TABLE "badges" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "challenge_participants" ADD COLUMN "completed_at" timestamp;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "kind" varchar(20) DEFAULT 'titles' NOT NULL;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "types" text[];--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "genre" varchar(40);--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "needs_rating" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "daily_cap" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "duration_days" integer;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "is_hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "event_rsvps" ADD COLUMN "reminded_at" timestamp;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "kind" varchar(20) DEFAULT 'discussion' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "ends_at" timestamp;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "created_by_id" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "is_cancelled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "event_id" text;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "event_stage_id" text;--> statement-breakpoint
ALTER TABLE "screen_votes" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "event_stages" ADD CONSTRAINT "event_stages_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_stages_event_idx" ON "event_stages" USING btree ("event_id","position");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_event_stage_id_event_stages_id_fk" FOREIGN KEY ("event_stage_id") REFERENCES "public"."event_stages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challenge_participants_challenge_idx" ON "challenge_participants" USING btree ("challenge_id");--> statement-breakpoint
CREATE INDEX "event_rsvps_event_idx" ON "event_rsvps" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "posts_event_main_uq" ON "posts" USING btree ("event_id") WHERE "posts"."event_id" is not null and "posts"."event_stage_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "posts_event_stage_uq" ON "posts" USING btree ("event_stage_id") WHERE "posts"."event_stage_id" is not null;--> statement-breakpoint
CREATE INDEX "screen_votes_link_idx" ON "screen_votes" USING btree ("link_id");--> statement-breakpoint
UPDATE "challenges" SET "slug" = 'genre-hopper' WHERE "slug" = 'read-around-the-world' AND NOT EXISTS (SELECT 1 FROM "challenges" WHERE "slug" = 'genre-hopper');--> statement-breakpoint
INSERT INTO "challenges" ("id", "slug", "name", "description", "goal", "unit", "background", "icon", "kind", "types", "genre", "daily_cap", "duration_days", "starts_at", "ends_at", "position") VALUES
  ('challenge_30_day_reading', '30-day-reading', '30-Day Reading Sprint', 'Finish 4 books in 30 days. Your 30 days start the moment you join.', 4, 'books', 'linear-gradient(110deg,#e9b8b0,#c97a74)', 'layers', 'titles', '{BOOK}', NULL, 3, 30, NULL, NULL, 1),
  ('challenge_binge_watch_club', 'binge-watch-club', 'The Binge Watch Club', 'Finish 4 series in 4 weeks. Your 4 weeks start the moment you join.', 4, 'series', 'linear-gradient(110deg,#4a1a20,#2a0c10)', 'popcorn', 'titles', '{SERIES}', NULL, 3, 28, NULL, NULL, 2),
  ('challenge_book_vs_screen_bingo', 'book-vs-screen-bingo', 'Book vs Screen Bingo', 'Read a book and watch its adaptation to fill a square. Fill all 9. Everything already on your shelves counts.', 9, 'squares', 'linear-gradient(110deg,#2f6f68,#123a36)', 'film', 'pairs', NULL, NULL, 3, NULL, NULL, NULL, 3),
  ('challenge_genre_hopper', 'genre-hopper', 'Genre Hopper', 'Finish books, movies or series from 8 different genres in 90 days.', 8, 'genres', 'linear-gradient(110deg,#6b4fc8,#2a1a5a)', 'globe', 'genres', NULL, NULL, 3, 90, NULL, NULL, 4),
  ('challenge_fright_fortnight', 'fright-fortnight', 'Fright Fortnight', 'Finish 5 horror books, movies or series in 14 days. Lights on is allowed.', 5, 'titles', 'linear-gradient(110deg,#3a3a3a,#111111)', 'ghost', 'titles', NULL, 'horror', 3, 14, NULL, NULL, 5),
  ('challenge_desi_stories', 'desi-stories', 'Desi Stories', 'Finish 6 Indian books, films or series in 60 days.', 6, 'titles', 'linear-gradient(110deg,#e08a2a,#8a2a10)', 'sparkle', 'titles', NULL, 'indian', 3, 60, NULL, NULL, 6),
  ('challenge_critics_month', 'critics-month', 'Critic’s Month', 'Write 10 reviews in 30 days. A review needs at least a couple of sentences to count.', 10, 'reviews', 'linear-gradient(110deg,#e6a020,#b0600a)', 'star', 'reviews', NULL, NULL, 3, 30, NULL, NULL, 7),
  ('challenge_reading_2027', 'reading-2027', '2027 Reading Challenge', 'Read 24 books between 1 January and 31 December 2027: two a month.', 24, 'books', 'linear-gradient(110deg,#c2284a,#7a1530)', 'book', 'titles', '{BOOK}', NULL, 3, NULL, '2027-01-01 00:00:00', '2028-01-01 00:00:00', 8)
ON CONFLICT ("slug") DO UPDATE SET
  "name" = EXCLUDED."name", "description" = EXCLUDED."description", "goal" = EXCLUDED."goal", "unit" = EXCLUDED."unit",
  "background" = EXCLUDED."background", "icon" = EXCLUDED."icon", "kind" = EXCLUDED."kind", "types" = EXCLUDED."types",
  "genre" = EXCLUDED."genre", "daily_cap" = EXCLUDED."daily_cap", "duration_days" = EXCLUDED."duration_days",
  "starts_at" = EXCLUDED."starts_at", "ends_at" = EXCLUDED."ends_at", "position" = EXCLUDED."position";--> statement-breakpoint
DELETE FROM "badges" WHERE "slug" = 'night-owl';--> statement-breakpoint
INSERT INTO "badges" ("id", "slug", "name", "description", "icon", "background", "position") VALUES
  ('badge_first_chapter', 'first-chapter', 'First Chapter', 'Finish your first book', 'book', 'linear-gradient(#f0a868,#c0602a)', 1),
  ('badge_bookworm', 'bookworm', 'Bookworm', 'Finish 50 books', 'book', 'linear-gradient(#e0702a,#a83a10)', 2),
  ('badge_film_buff', 'film-buff', 'Film Buff', 'Finish 25 movies', 'film', 'linear-gradient(#5a6ad0,#26306e)', 3),
  ('badge_binge_watcher', 'binge-watcher', 'Binge Watcher', 'Finish 10 series', 'play', 'linear-gradient(#c2284a,#7a1530)', 4),
  ('badge_both_sides', 'both-sides', 'Both Sides', 'Finish a book and its adaptation', 'layers', 'linear-gradient(#2f8f84,#124a44)', 5),
  ('badge_genre_explorer', 'genre-explorer', 'Genre Explorer', 'Finish titles from 10 different genres', 'compass', 'linear-gradient(#8a6ad8,#3a2280)', 6),
  ('badge_fearless', 'fearless', 'Fearless', 'Finish 10 horror titles', 'ghost', 'linear-gradient(#3a3a3a,#111111)', 7),
  ('badge_hopeless_romantic', 'hopeless-romantic', 'Hopeless Romantic', 'Finish 20 romances', 'heart', 'linear-gradient(#f08aa0,#c2284a)', 8),
  ('badge_first_take', 'first-take', 'First Take', 'Rate your first title', 'star', 'linear-gradient(#f2c94c,#c08a10)', 9),
  ('badge_critic', 'critic', 'Critic', 'Write 25 reviews', 'edit', 'linear-gradient(#d07a3a,#7a3a10)', 10),
  ('badge_playlist_pro', 'playlist-pro', 'Playlist Pro', 'Create 5 playlists', 'star', 'linear-gradient(#e6a020,#b0600a)', 11),
  ('badge_debater', 'debater', 'The Debater', 'Vote on 10 Book-vs-Screen matchups', 'chart', 'linear-gradient(#4aa0c8,#1a5a7a)', 12),
  ('badge_community_contributor', 'community-contributor', 'Community Contributor', 'Write 25 posts or comments', 'users', 'linear-gradient(#b0408a,#6a1a5a)', 13),
  ('badge_conversation_starter', 'conversation-starter', 'Conversation Starter', 'Start 20 discussions', 'msg', 'linear-gradient(#2a8a7a,#0e4a44)', 14),
  ('badge_front_row', 'front-row', 'Front Row', 'RSVP to 3 events', 'cal', 'linear-gradient(#e86a4a,#9a2a1a)', 15),
  ('badge_challenge_champion', 'challenge-champion', 'Challenge Champion', 'Complete a challenge', 'trophy', 'linear-gradient(#e8c050,#a07010)', 16),
  ('badge_fan_favourite', 'fan-favourite', 'Fan Favourite', 'Get 10 followers', 'sparkle', 'linear-gradient(#f08ad0,#9a2a8a)', 17)
ON CONFLICT ("slug") DO UPDATE SET
  "name" = EXCLUDED."name", "description" = EXCLUDED."description", "icon" = EXCLUDED."icon",
  "background" = EXCLUDED."background", "position" = EXCLUDED."position";
