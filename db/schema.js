// The Plot & Playlist: database schema (Drizzle ORM, PostgreSQL)
// It covers every phase of the plan, so later phases add features, not tables.
// After changing it, run:  npm run db:generate  then  npm run db:migrate
import { relations, sql } from 'drizzle-orm';
import { customType } from 'drizzle-orm/pg-core';
import {
  pgTable,
  pgEnum,
  text,
  varchar,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp('created_at', { mode: 'date' }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { mode: 'date' })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ───────────────────────────── Enums ─────────────────────────────
export const roleEnum = pgEnum('role', ['USER', 'MODERATOR', 'ADMIN']);
export const titleTypeEnum = pgEnum('title_type', ['BOOK', 'MOVIE', 'SERIES']);
export const shelfStatusEnum = pgEnum('shelf_status', ['WANT', 'IN_PROGRESS', 'FINISHED', 'DROPPED']);
export const memberRoleEnum = pgEnum('member_role', ['MEMBER', 'MODERATOR', 'OWNER']);
export const screenSideEnum = pgEnum('screen_side', ['BOOK', 'SCREEN']);
export const reportStatusEnum = pgEnum('report_status', ['OPEN', 'ACTIONED', 'DISMISSED']);

// ───────────────────────────── People ─────────────────────────────
// Column keys used by Auth.js (id, name, email, emailVerified, image) must keep these names.
export const users = pgTable('users', {
  id: id(),
  name: text('name'),
  username: varchar('username', { length: 32 }).unique(),
  email: text('email').unique(),
  emailVerified: timestamp('email_verified', { mode: 'date' }),
  image: text('image'),
  bio: varchar('bio', { length: 280 }),
  location: varchar('location', { length: 80 }),
  role: roleEnum('role').notNull().default('USER'),
  isBanned: boolean('is_banned').notNull().default(false),
  // Private profiles hide shelves and activity from everyone but the owner (reviews stay on title pages)
  isPrivate: boolean('is_private').notNull().default(false),
  // Email + password sign-in: scrypt hash (never the password itself). Empty for accounts without a password.
  passwordHash: text('password_hash'),
  // Goes up when the password changes, which signs out every other device.
  sessionVersion: integer('session_version').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// "Forgot password" links. Only a hash of the token is stored; links expire after an hour and work once.
export const passwordResets = pgTable(
  'password_resets',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
    usedAt: timestamp('used_at', { mode: 'date' }),
    createdAt: createdAt(),
  },
  (t) => [index('password_resets_user_idx').on(t.userId)],
);

// "Confirm your email" links. Only a hash of the link's code is stored, so a database leak can't be
// used to confirm anyone's email. A link only works for the address it was sent to.
export const emailVerifications = pgTable(
  'email_verifications',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 254 }).notNull(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
    usedAt: timestamp('used_at', { mode: 'date' }),
    createdAt: createdAt(),
  },
  (t) => [index('email_verifications_user_idx').on(t.userId)],
);

// Counts attempts (log-ins, sign-ups, reset requests) per email or address to slow down password guessing.
export const authAttempts = pgTable('auth_attempts', {
  key: varchar('key', { length: 200 }).primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: timestamp('reset_at', { mode: 'date' }).notNull(),
});

export const accounts = pgTable(
  'accounts',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable('sessions', {
  sessionToken: text('session_token').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { mode: 'date' }).notNull(),
});

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { mode: 'date' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

const bytea = customType({ dataType: () => 'bytea' });

// Profile photos: small (256×256 WebP, ~20 KB), so they live in the database. Served by /api/avatar/[userId].
export const avatars = pgTable('avatars', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  mime: varchar('mime', { length: 30 }).notNull(),
  data: bytea('data').notNull(),
  updatedAt: updatedAt(),
});

export const follows = pgTable(
  'follows',
  {
    followerId: text('follower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followingId: text('following_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followingId] }),
    index('follows_following_idx').on(t.followingId),
  ],
);

// ───────────────────────────── Catalog ─────────────────────────────
export const titles = pgTable(
  'titles',
  {
    id: id(),
    slug: varchar('slug', { length: 120 }).notNull().unique(),
    // Stable key from an import source (starter catalog id, "ol:OL123W", "tmdb:movie:550"); prevents duplicates on re-import
    sourceKey: varchar('source_key', { length: 80 }).unique(),
    type: titleTypeEnum('type').notNull(),
    title: text('title').notNull(),
    creator: text('creator').notNull(),
    year: integer('year'),
    synopsis: text('synopsis'),
    coverUrl: text('cover_url'),
    // Designed fallback cover, shown until a real cover exists
    coverColors: text('cover_colors').array(),
    coverFont: varchar('cover_font', { length: 20 }),
    coverMotif: varchar('cover_motif', { length: 20 }),
    // External identifiers for cover sync and imports
    isbn: varchar('isbn', { length: 20 }),
    openLibraryId: varchar('open_library_id', { length: 40 }),
    tmdbId: integer('tmdb_id'),
    imdbId: varchar('imdb_id', { length: 16 }),
    tvmazeId: integer('tvmaze_id'),
    imdbRating: real('imdb_rating'), // from OMDb, shown on movie & series pages
    // Stats, refreshed by background jobs
    ratingAvg: real('rating_avg').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    baseRating: real('base_rating'), // editorial/seed rating, shown until enough user ratings exist
    popularity: real('popularity').notNull().default(0),
    // When covers/details were last looked up on Open Library or TMDB (null = never)
    metadataSyncedAt: timestamp('metadata_synced_at', { mode: 'date' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('titles_type_idx').on(t.type),
    index('titles_title_idx').on(t.title),
    // Trigram indexes for fuzzy search (extension enabled in migration 0001)
    index('titles_title_trgm_idx').using('gin', t.title.op('gin_trgm_ops')),
    index('titles_creator_trgm_idx').using('gin', t.creator.op('gin_trgm_ops')),
  ],
);

export const genres = pgTable('genres', {
  id: id(),
  slug: varchar('slug', { length: 40 }).notNull().unique(),
  name: text('name').notNull(),
});

export const titleGenres = pgTable(
  'title_genres',
  {
    titleId: text('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    genreId: text('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'cascade' }),
    isPrimary: boolean('is_primary').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.titleId, t.genreId] }), index('title_genres_genre_idx').on(t.genreId)],
);

// Book ↔ screen adaptation pairs (powers "Books → Screen")
export const titleLinks = pgTable(
  'title_links',
  {
    id: id(),
    sourceId: text('source_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    adaptationId: text('adaptation_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('title_links_pair_uq').on(t.sourceId, t.adaptationId)],
);

// ───────────────────────────── Personal tracking ─────────────────────────────
export const shelfItems = pgTable(
  'shelf_items',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    titleId: text('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    status: shelfStatusEnum('status').notNull(),
    progress: integer('progress'), // percent, page or episode depending on type
    progressOf: integer('progress_of'),
    startedAt: timestamp('started_at', { mode: 'date' }),
    finishedAt: timestamp('finished_at', { mode: 'date' }),
    favourite: boolean('favourite').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('shelf_user_title_uq').on(t.userId, t.titleId),
    index('shelf_user_status_idx').on(t.userId, t.status),
  ],
);

export const reviews = pgTable(
  'reviews',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    titleId: text('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    rating: real('rating').notNull(), // 0.5 – 5 in halves
    body: text('body'),
    spoiler: boolean('spoiler').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('reviews_user_title_uq').on(t.userId, t.titleId),
    index('reviews_title_idx').on(t.titleId),
  ],
);

export const readingGoals = pgTable(
  'reading_goals',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    target: integer('target').notNull(),
  },
  (t) => [uniqueIndex('reading_goals_user_year_uq').on(t.userId, t.year)],
);

export const quizProfiles = pgTable('quiz_profiles', {
  id: id(),
  userId: text('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  answers: jsonb('answers').notNull(), // { genres:[], mood:[], style:[], format:[], love:[], rec:[] }
  updatedAt: updatedAt(),
});

// ───────────────────────────── Playlists ─────────────────────────────
export const playlists = pgTable(
  'playlists',
  {
    id: id(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 60 }).notNull(),
    description: varchar('description', { length: 400 }),
    background: text('background'), // CSS gradient for the card
    art: varchar('art', { length: 20 }), // icon drawn on the card
    icon: varchar('icon', { length: 20 }),
    isPublic: boolean('is_public').notNull().default(true),
    featured: boolean('featured').notNull().default(false),
    // Set for the starter playlists imported by setup, so re-running setup updates instead of duplicating.
    seedKey: varchar('seed_key', { length: 40 }).unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('playlists_owner_idx').on(t.ownerId),
    index('playlists_public_idx').on(t.isPublic, t.featured),
  ],
);

export const playlistItems = pgTable(
  'playlist_items',
  {
    playlistId: text('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    titleId: text('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    note: varchar('note', { length: 200 }),
    addedAt: timestamp('added_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.playlistId, t.titleId] }),
    index('playlist_items_order_idx').on(t.playlistId, t.position),
  ],
);

export const playlistLikes = pgTable(
  'playlist_likes',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    playlistId: text('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.playlistId] })],
);

// ───────────────────────────── Community ─────────────────────────────
export const communities = pgTable('communities', {
  id: id(),
  slug: varchar('slug', { length: 60 }).notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  icon: varchar('icon', { length: 20 }),
  background: text('background'),
  createdById: text('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
});

export const communityMembers = pgTable(
  'community_members',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    communityId: text('community_id')
      .notNull()
      .references(() => communities.id, { onDelete: 'cascade' }),
    role: memberRoleEnum('role').notNull().default('MEMBER'),
    joinedAt: timestamp('joined_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.communityId] })],
);

export const posts = pgTable(
  'posts',
  {
    id: id(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    communityId: text('community_id').references(() => communities.id, { onDelete: 'set null' }),
    // The first linked title (kept for older code); all linked titles are in post_titles.
    titleId: text('title_id').references(() => titles.id, { onDelete: 'set null' }),
    tag: varchar('tag', { length: 40 }),
    heading: varchar('heading', { length: 160 }).notNull(),
    body: text('body'),
    spoiler: boolean('spoiler').notNull().default(false),
    isHidden: boolean('is_hidden').notNull().default(false), // set by moderators
    // Event discussion threads: set for an event's main thread (and its stage, for book-club stages).
    // These posts live on the event page, never in the feed.
    eventId: text('event_id').references(() => events.id, { onDelete: 'cascade' }),
    eventStageId: text('event_stage_id').references(() => eventStages.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('posts_event_main_uq')
      .on(t.eventId)
      .where(sql`${t.eventId} is not null and ${t.eventStageId} is null`),
    uniqueIndex('posts_event_stage_uq')
      .on(t.eventStageId)
      .where(sql`${t.eventStageId} is not null`),
    index('posts_created_idx').on(t.createdAt),
    index('posts_community_idx').on(t.communityId, t.createdAt),
    index('posts_author_idx').on(t.authorId),
  ],
);

/** The books, movies and series a post is about (up to 5, in the order they were added). */
export const postTitles = pgTable(
  'post_titles',
  {
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    titleId: text('title_id')
      .notNull()
      .references(() => titles.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.postId, t.titleId] }), index('post_titles_title_idx').on(t.titleId)],
);

export const comments = pgTable(
  'comments',
  {
    id: id(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentId: text('parent_id'),
    body: text('body').notNull(),
    isHidden: boolean('is_hidden').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('comments_post_idx').on(t.postId, t.createdAt), index('comments_author_idx').on(t.authorId)],
);

export const reactions = pgTable(
  'reactions',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: text('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    commentId: text('comment_id').references(() => comments.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 20 }).notNull().default('like'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('reactions_post_uq')
      .on(t.userId, t.postId, t.kind)
      .where(sql`${t.postId} is not null`),
    uniqueIndex('reactions_comment_uq')
      .on(t.userId, t.commentId, t.kind)
      .where(sql`${t.commentId} is not null`),
  ],
);

export const bookmarks = pgTable(
  'bookmarks',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.postId] })],
);

export const polls = pgTable('polls', {
  id: id(),
  postId: text('post_id')
    .notNull()
    .unique()
    .references(() => posts.id, { onDelete: 'cascade' }),
  question: text('question').notNull(),
  closesAt: timestamp('closes_at', { mode: 'date' }),
});

export const pollOptions = pgTable('poll_options', {
  id: id(),
  pollId: text('poll_id')
    .notNull()
    .references(() => polls.id, { onDelete: 'cascade' }),
  label: varchar('label', { length: 80 }).notNull(),
  position: integer('position').notNull().default(0),
});

export const pollVotes = pgTable(
  'poll_votes',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    optionId: text('option_id')
      .notNull()
      .references(() => pollOptions.id, { onDelete: 'cascade' }),
    // One vote per person per poll (the database enforces it).
    pollId: text('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.optionId] }),
    uniqueIndex('poll_votes_one_uq').on(t.userId, t.pollId),
  ],
);

export const challenges = pgTable('challenges', {
  id: id(),
  slug: varchar('slug', { length: 60 }).notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  goal: integer('goal').notNull(), // how many things to log
  unit: varchar('unit', { length: 20 }).notNull(), // "books", "series", "squares"…
  background: text('background'),
  icon: varchar('icon', { length: 20 }),
  // What counts: titles (finished titles), pairs (a book + its adaptation), genres (different genres), reviews
  kind: varchar('kind', { length: 20 }).notNull().default('titles'),
  types: text('types').array(), // BOOK / MOVIE / SERIES; null = all
  genre: varchar('genre', { length: 40 }), // genre slug; null = any
  needsRating: boolean('needs_rating').notNull().default(false), // a title only counts once you've rated it
  dailyCap: integer('daily_cap').notNull().default(3), // most things that count on one day
  // When it runs: fixed dates, or a personal window that starts when you join, or (neither) all-time
  startsAt: timestamp('starts_at', { mode: 'date' }),
  endsAt: timestamp('ends_at', { mode: 'date' }),
  durationDays: integer('duration_days'),
  isHidden: boolean('is_hidden').notNull().default(false),
  position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});

export const challengeParticipants = pgTable(
  'challenge_participants',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    challengeId: text('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    progress: integer('progress').notNull().default(0), // last worked-out progress (for profiles)
    joinedAt: timestamp('joined_at', { mode: 'date' }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { mode: 'date' }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.challengeId] }),
    index('challenge_participants_challenge_idx').on(t.challengeId),
  ],
);

export const events = pgTable(
  'events',
  {
    id: id(),
    name: text('name').notNull(),
    subtitle: text('subtitle'),
    description: text('description'),
    // watch-along | read-along | book-club | release | discussion
    kind: varchar('kind', { length: 20 }).notNull().default('discussion'),
    startsAt: timestamp('starts_at', { mode: 'date' }).notNull(),
    endsAt: timestamp('ends_at', { mode: 'date' }),
    communityId: text('community_id').references(() => communities.id, { onDelete: 'set null' }),
    titleId: text('title_id').references(() => titles.id, { onDelete: 'set null' }),
    createdById: text('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    isCancelled: boolean('is_cancelled').notNull().default(false),
    discussionLocked: boolean('discussion_locked').notNull().default(false), // host closed the chat
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [index('events_starts_idx').on(t.startsAt)],
);

/** Book-club stages: "Chapters 1–8 by Sunday". Each opens its own spoiler-safe thread on its date. */
export const eventStages = pgTable(
  'event_stages',
  {
    id: id(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
    label: varchar('label', { length: 120 }).notNull(),
    opensAt: timestamp('opens_at', { mode: 'date' }).notNull(),
  },
  (t) => [index('event_stages_event_idx').on(t.eventId, t.position)],
);

export const eventRsvps = pgTable(
  'event_rsvps',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    remindedAt: timestamp('reminded_at', { mode: 'date' }), // when the "starting soon" notification went out
  },
  (t) => [primaryKey({ columns: [t.userId, t.eventId] }), index('event_rsvps_event_idx').on(t.eventId)],
);

export const screenVotes = pgTable(
  'screen_votes',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    linkId: text('link_id')
      .notNull()
      .references(() => titleLinks.id, { onDelete: 'cascade' }),
    side: screenSideEnum('side').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.linkId] }), index('screen_votes_link_idx').on(t.linkId)],
);

// ───────────────────────────── System ─────────────────────────────
export const badges = pgTable('badges', {
  id: id(),
  slug: varchar('slug', { length: 40 }).notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  icon: varchar('icon', { length: 20 }).notNull(),
  background: text('background').notNull(),
  position: integer('position').notNull().default(0),
});

export const userBadges = pgTable(
  'user_badges',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeId: text('badge_id')
      .notNull()
      .references(() => badges.id, { onDelete: 'cascade' }),
    earnedAt: timestamp('earned_at', { mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badgeId] })],
);

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    type: varchar('type', { length: 30 }).notNull(), // like, comment, follow, event, badge…
    data: jsonb('data'),
    readAt: timestamp('read_at', { mode: 'date' }),
    createdAt: createdAt(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.readAt)],
);

export const reports = pgTable(
  'reports',
  {
    id: id(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: varchar('target_type', { length: 20 }).notNull(), // post | comment | user | playlist
    targetId: text('target_id').notNull(),
    reason: text('reason').notNull(),
    status: reportStatusEnum('status').notNull().default('OPEN'),
    createdAt: createdAt(),
    resolvedAt: timestamp('resolved_at', { mode: 'date' }),
  },
  (t) => [
    index('reports_status_idx').on(t.status, t.createdAt),
    index('reports_target_idx').on(t.targetType, t.targetId),
  ],
);

export const media = pgTable('media', {
  id: id(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  postId: text('post_id').references(() => posts.id, { onDelete: 'set null' }),
  url: text('url').notNull(),
  kind: varchar('kind', { length: 20 }).notNull(), // image | avatar | cover
  width: integer('width'),
  height: integer('height'),
  createdAt: createdAt(),
});

// ───────────────────────────── Relations (for db.query.*) ─────────────────────────────
export const usersRelations = relations(users, ({ many, one }) => ({
  shelfItems: many(shelfItems),
  reviews: many(reviews),
  playlists: many(playlists),
  posts: many(posts),
  quizProfile: one(quizProfiles, { fields: [users.id], references: [quizProfiles.userId] }),
}));
export const titlesRelations = relations(titles, ({ many }) => ({
  genres: many(titleGenres),
  reviews: many(reviews),
  shelfItems: many(shelfItems),
}));
export const genresRelations = relations(genres, ({ many }) => ({ titles: many(titleGenres) }));
export const titleGenresRelations = relations(titleGenres, ({ one }) => ({
  title: one(titles, { fields: [titleGenres.titleId], references: [titles.id] }),
  genre: one(genres, { fields: [titleGenres.genreId], references: [genres.id] }),
}));
export const titleLinksRelations = relations(titleLinks, ({ one }) => ({
  source: one(titles, { fields: [titleLinks.sourceId], references: [titles.id] }),
  adaptation: one(titles, { fields: [titleLinks.adaptationId], references: [titles.id] }),
}));
export const shelfItemsRelations = relations(shelfItems, ({ one }) => ({
  user: one(users, { fields: [shelfItems.userId], references: [users.id] }),
  title: one(titles, { fields: [shelfItems.titleId], references: [titles.id] }),
}));
export const reviewsRelations = relations(reviews, ({ one }) => ({
  user: one(users, { fields: [reviews.userId], references: [users.id] }),
  title: one(titles, { fields: [reviews.titleId], references: [titles.id] }),
}));
export const playlistsRelations = relations(playlists, ({ one, many }) => ({
  owner: one(users, { fields: [playlists.ownerId], references: [users.id] }),
  items: many(playlistItems),
  likes: many(playlistLikes),
}));
export const playlistItemsRelations = relations(playlistItems, ({ one }) => ({
  playlist: one(playlists, { fields: [playlistItems.playlistId], references: [playlists.id] }),
  title: one(titles, { fields: [playlistItems.titleId], references: [titles.id] }),
}));
export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
  community: one(communities, { fields: [posts.communityId], references: [communities.id] }),
  title: one(titles, { fields: [posts.titleId], references: [titles.id] }),
  comments: many(comments),
  reactions: many(reactions),
}));
export const commentsRelations = relations(comments, ({ one }) => ({
  post: one(posts, { fields: [comments.postId], references: [posts.id] }),
  author: one(users, { fields: [comments.authorId], references: [users.id] }),
}));
export const communitiesRelations = relations(communities, ({ many }) => ({
  members: many(communityMembers),
  posts: many(posts),
}));
export const communityMembersRelations = relations(communityMembers, ({ one }) => ({
  user: one(users, { fields: [communityMembers.userId], references: [users.id] }),
  community: one(communities, { fields: [communityMembers.communityId], references: [communities.id] }),
}));
