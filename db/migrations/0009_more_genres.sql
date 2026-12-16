-- Ten more genres, each with its own tab. Titles get them from: npm run catalog:genres (or Admin → Titles).
INSERT INTO "genres" ("id", "slug", "name") VALUES
  ('genre_psychological_thriller', 'psychological-thriller', 'Psychological Thriller'),
  ('genre_psychological_horror', 'psychological-horror', 'Psychological Horror'),
  ('genre_gore', 'gore', 'Gore'),
  ('genre_young_adult', 'young-adult', 'Young Adult'),
  ('genre_graphic_novels', 'graphic-novels', 'Graphic Novels & Manga'),
  ('genre_self_help', 'self-help', 'Self-Help'),
  ('genre_animation', 'animation', 'Animation & Anime'),
  ('genre_historical', 'historical', 'Historical & War'),
  ('genre_family', 'family', 'Family & Kids'),
  ('genre_superhero', 'superhero', 'Superhero')
ON CONFLICT ("slug") DO NOTHING;
