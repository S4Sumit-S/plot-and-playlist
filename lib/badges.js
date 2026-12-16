// Which badge is earned for what. The badges themselves (names, colours, icons) are rows in the
// database, created by the migrations; this file says which number each one watches and how high it must be.

export const BADGE_RULES = {
  'first-chapter': { metric: 'books', need: 1 },
  bookworm: { metric: 'books', need: 50 },
  'film-buff': { metric: 'movies', need: 25 },
  'binge-watcher': { metric: 'series', need: 10 },
  'both-sides': { metric: 'pairs', need: 1 },
  'genre-explorer': { metric: 'genres', need: 10 },
  fearless: { metric: 'horror', need: 10 },
  'hopeless-romantic': { metric: 'romance', need: 20 },
  'first-take': { metric: 'ratings', need: 1 },
  critic: { metric: 'reviews', need: 25 },
  'playlist-pro': { metric: 'playlists', need: 5 },
  debater: { metric: 'votes', need: 10 },
  'community-contributor': { metric: 'contributions', need: 25 },
  'conversation-starter': { metric: 'posts', need: 20 },
  'front-row': { metric: 'rsvps', need: 3 },
  'challenge-champion': { metric: 'challenges', need: 1 },
  'fan-favourite': { metric: 'followers', need: 10 },
};

/** Badge slugs these numbers have earned. */
export function earnedSlugs(metrics) {
  return Object.entries(BADGE_RULES)
    .filter(([, r]) => (metrics?.[r.metric] ?? 0) >= r.need)
    .map(([slug]) => slug);
}

/** How far along a badge someone is: { have, need } (have is capped at need). */
export function badgeProgress(slug, metrics) {
  const r = BADGE_RULES[slug];
  if (!r) return null;
  return { have: Math.min(metrics?.[r.metric] ?? 0, r.need), need: r.need };
}

/**
 * Every number a badge can depend on, for one member ($1), in one query. $2 is how long a review
 * must be to count as written. Plain SQL so the app and the command-line scripts share it.
 */
export const METRICS_SQL = `
  with fin as (
    select s.title_id, t.type::text as type from shelf_items s join titles t on t.id = s.title_id
    where s.user_id = $1 and s.status = 'FINISHED'
  )
  select
    (select count(*) from fin where type = 'BOOK')::int as books,
    (select count(*) from fin where type = 'MOVIE')::int as movies,
    (select count(*) from fin where type = 'SERIES')::int as series,
    (select count(*) from fin where exists (select 1 from title_genres tg join genres g on g.id = tg.genre_id
      where tg.title_id = fin.title_id and g.slug = 'horror'))::int as horror,
    (select count(*) from fin where exists (select 1 from title_genres tg join genres g on g.id = tg.genre_id
      where tg.title_id = fin.title_id and g.slug = 'romance'))::int as romance,
    (select count(distinct tg.genre_id) from fin join title_genres tg on tg.title_id = fin.title_id and tg.is_primary)::int as genres,
    (select count(*) from title_links l where l.source_id in (select title_id from fin)
      and l.adaptation_id in (select title_id from fin))::int as pairs,
    (select count(*) from reviews where user_id = $1)::int as ratings,
    (select count(*) from reviews where user_id = $1 and length(coalesce(body, '')) >= $2)::int as reviews,
    (select count(*) from playlists where owner_id = $1)::int as playlists,
    (select count(*) from posts where author_id = $1 and event_id is null and is_hidden = false)::int as posts,
    (select count(*) from comments where author_id = $1 and is_hidden = false)::int as comments,
    (select count(*) from screen_votes where user_id = $1)::int as votes,
    (select count(*) from event_rsvps where user_id = $1)::int as rsvps,
    (select count(*) from challenge_participants where user_id = $1 and completed_at is not null)::int as challenges,
    (select count(*) from follows f join users fu on fu.id = f.follower_id
      where f.following_id = $1 and fu.is_banned = false)::int as followers`;

/** Adds badges ($2: comma-separated slugs) for a member ($1); returns the newly earned ones. */
export const AWARD_SQL = `
  with added as (
    insert into user_badges (user_id, badge_id)
    select $1, b.id from badges b where b.slug = any(string_to_array($2, ','))
    on conflict do nothing
    returning badge_id
  )
  select b.id, b.slug, b.name from added join badges b on b.id = added.badge_id`;

export const withContributions = (m = {}) => ({ ...m, contributions: (m.posts || 0) + (m.comments || 0) });
