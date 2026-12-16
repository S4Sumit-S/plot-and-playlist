-- Bollywood & Indian (Movies & Series) / Indian Writing (Books). Tag titles with: npm run catalog:genres
INSERT INTO "genres" ("id", "slug", "name") VALUES ('genre_indian', 'indian', 'Bollywood & Indian')
ON CONFLICT ("slug") DO NOTHING;
