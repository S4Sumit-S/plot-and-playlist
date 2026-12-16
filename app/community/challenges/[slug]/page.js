import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq, sql } from 'drizzle-orm';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import Cover from '@/components/Cover';
import LocalTime from '@/components/LocalTime';
import { getCurrentUser, isStaff } from '@/lib/session';
import { db, schema } from '@/lib/db';
import CommunityGate from '@/components/community/Gate';
import JoinChallenge from '@/components/challenges/JoinChallenge';
import { getChallenge, leaderboard, countedItems } from '@/services/challenges';
import { getCatalog, GENRE_LABELS } from '@/services/catalog';
import { KINDS, whatCounts, whenText, daysLeft, windowFor, percent } from '@/lib/challenge-rules';

export const dynamic = 'force-dynamic';

const DAY = 86_400_000;
const lastDay = (d) => new Date(new Date(d).getTime() - DAY / 2).toISOString();

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const user = await getCurrentUser();
  const c = user ? await getChallenge(slug, { id: user.id, role: user.role }) : null;
  return { title: c ? `${c.name} · Challenges` : 'Challenges' };
}

/** Books and screen titles where the member has finished one side: ideas for bingo squares. */
async function halfDone(userId, pairs) {
  const rows = await db
    .select({ id: schema.shelfItems.titleId })
    .from(schema.shelfItems)
    .where(and(eq(schema.shelfItems.userId, userId), eq(schema.shelfItems.status, 'FINISHED')));
  const done = new Set(rows.map((r) => r.id));
  return pairs
    .filter(([b, s]) => done.has(b.id) !== done.has(s.id))
    .map(([b, s]) => ({ book: b, screen: s, bookDone: done.has(b.id) }));
}

export default async function ChallengePage({ params }) {
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user)
    return <CommunityGate callbackUrl={`/community/challenges/${slug}`} title="Log in to join challenges" />;
  const viewer = { id: user.id, role: user.role };
  const c = await getChallenge(slug, viewer);
  if (!c || (c.isHidden && !isStaff(user))) notFound();

  const [board, items, cat] = await Promise.all([
    leaderboard(c, 10),
    c.joined ? countedItems(c, user.id) : [],
    getCatalog(),
  ]);
  const counted = items.filter((i) => i.counts);
  const capped = items.length - counted.length;
  const done = Math.min(c.progress, c.goal);
  const pct = percent(c.progress, c.goal);
  const left = c.joined ? daysLeft(c, c.joinedAt) : null;
  const win = c.joined ? windowFor(c, c.joinedAt) : windowFor(c, null);

  // What counted, ready to show
  let shown = [];
  if (c.kind === 'titles') shown = counted.map((i) => cat.byId.get(i.key)).filter(Boolean);
  if (c.kind === 'pairs')
    shown = counted
      .map((i) => cat.pairs.find((p) => p[2] === i.key))
      .filter(Boolean)
      .map(([book, screen]) => ({ book, screen }));
  if (c.kind === 'reviews' && counted.length) {
    const rows = await db
      .select({ titleId: schema.reviews.titleId })
      .from(schema.reviews)
      .where(sql`${schema.reviews.id} = any(string_to_array(${counted.map((i) => i.key).join(',')}, ','))`);
    shown = rows.map((r) => cat.byId.get(r.titleId)).filter(Boolean);
  }
  const ideas = c.kind === 'pairs' && c.joined ? (await halfDone(user.id, cat.pairs)).slice(0, 6) : [];
  const genreLabel = c.genre ? GENRE_LABELS[c.genre] : null;
  const when = whenText(c);

  return (
    <div className="wrap chdetail">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/community/challenges">
          <Icon name="arrowL" /> Challenges
        </Link>
      </nav>

      <header className="chal chal-hero" style={{ background: c.background }}>
        <span className="art" aria-hidden="true">
          <Icon name={c.icon || 'trophy'} />
        </span>
        <p className="chal-kicker">
          {c.phase === 'upcoming' ? 'Coming up' : c.phase === 'ended' ? 'Finished' : 'Challenge'} ·{' '}
          {c.participants} taking part
        </p>
        <h1>{c.name}</h1>
        {c.description && <p className="chal-desc">{c.description}</p>}
        <div className="chal-cta">
          <JoinChallenge id={c.id} slug={c.slug} joined={c.joined} ended={c.phase === 'ended'} />
        </div>
      </header>

      <div className="chcols">
        <div className="cmain">
          {c.joined && (
            <section className="panel box" aria-labelledby="prog-h">
              <h2 id="prog-h" className="h2">
                Your progress
              </h2>
              <div className="bigprog">
                <b>{done}</b>
                <span>
                  of {c.goal} {c.unit}
                </span>
                {c.completedAt ? (
                  <span className="okchip">
                    <Icon name="award" /> Completed{' '}
                    <LocalTime iso={new Date(c.completedAt).toISOString()} format="date" />
                  </span>
                ) : c.phase === 'upcoming' ? (
                  <span className="muted">
                    Starts <LocalTime iso={c.startsAt} format="date" utc />
                  </span>
                ) : left !== null ? (
                  <span className="muted">
                    {left} day{left === 1 ? '' : 's'} left
                  </span>
                ) : null}
              </div>
              <div className="pbar big">
                <span>
                  <i style={{ width: `${pct}%` }} />
                </span>
                {pct}%
              </div>

              {c.kind === 'pairs' ? (
                <>
                  <div className="bingo" role="list" aria-label="Bingo card">
                    {Array.from({ length: Math.max(c.goal, shown.length) }, (_, i) => shown[i]).map(
                      (sq, i) =>
                        sq ? (
                          <div
                            key={i}
                            className="sq on"
                            role="listitem"
                            title={`${sq.book.title} + ${sq.screen.title}`}
                          >
                            <Cover title={sq.book} small />
                            <Cover title={sq.screen} small />
                          </div>
                        ) : (
                          <div key={i} className="sq" role="listitem" aria-label="Empty square">
                            <Icon name="layers" />
                          </div>
                        ),
                    )}
                  </div>
                  {ideas.length > 0 && !c.completedAt && (
                    <>
                      <h3 className="h3">Halfway there</h3>
                      <p className="muted small">
                        You’ve finished one side of these. Finish the other to fill a square.
                      </p>
                      <ul className="ideas">
                        {ideas.map(({ book, screen, bookDone }) => {
                          const next = bookDone ? screen : book;
                          return (
                            <li key={book.id + screen.id}>
                              <Link href={`/title/${next.slug}`}>
                                <Icon name={bookDone ? 'film' : 'book'} /> {bookDone ? 'Watch' : 'Read'}{' '}
                                <b>{next.title}</b>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </>
              ) : c.kind === 'genres' ? (
                <div className="chips">
                  {counted.map((i) => (
                    <span key={i.key} className="chip">
                      <Icon name="check" /> {GENRE_LABELS[i.key] || i.key}
                    </span>
                  ))}
                </div>
              ) : shown.length > 0 ? (
                <div className="chtitles">
                  {shown.slice(0, 48).map((t) => (
                    <Link key={t.id} href={`/title/${t.slug}`} title={t.title}>
                      <Cover title={t} small />
                    </Link>
                  ))}
                </div>
              ) : null}

              {!items.length && c.phase !== 'upcoming' && (
                <p className="muted empty">
                  Nothing counted yet.{' '}
                  {c.kind === 'reviews'
                    ? 'Write a review on any title page to get started.'
                    : 'Mark something as Finished on its title page and it will show up here.'}
                </p>
              )}
              {capped > 0 && (
                <p className="muted small">
                  {capped} more didn’t count because of the daily limit ({c.dailyCap} a day).
                </p>
              )}
            </section>
          )}

          <section className="panel box" aria-labelledby="how-h">
            <h2 id="how-h" className="h2">
              How it works
            </h2>
            <ul className="howlist">
              <li>
                <Icon name="check" />
                <span>
                  <b>What counts:</b> {whatCounts(c, genreLabel)}
                </span>
              </li>
              <li>
                <Icon name="cal" />
                <span>
                  <b>When:</b>{' '}
                  {when || (
                    <>
                      <LocalTime iso={win.start?.toISOString() ?? c.startsAt} format="date" utc /> to{' '}
                      <LocalTime iso={lastDay(win.end ?? c.endsAt)} format="date" utc />.
                    </>
                  )}
                  {c.joined && c.durationDays && !c.startsAt && win.end && (
                    <>
                      {' '}
                      Yours runs until <LocalTime iso={win.end.toISOString()} format="datetime" />.
                    </>
                  )}
                </span>
              </li>
              <li>
                <Icon name="trophy" />
                <span>
                  <b>Goal:</b> {c.goal} {c.unit} ({KINDS[c.kind]?.label.toLowerCase()}).
                </span>
              </li>
              <li>
                <Icon name="clock" />
                <span>
                  <b>Fair play:</b> each title counts once, and up to {c.dailyCap} things count per day
                  {c.durationDays || c.startsAt ? '' : ' (for things with a finish date)'}. It’s an honour
                  system: log what you’ve really read and watched.
                </span>
              </li>
            </ul>
          </section>
        </div>

        <aside className="rcol">
          <section className="panel box" aria-labelledby="lb-h">
            <h2 id="lb-h" className="h2">
              <Icon name="trophy" /> Leaderboard
            </h2>
            {board.length === 0 ? (
              <p className="muted">No one has joined yet. Be the first!</p>
            ) : (
              <ol className="board">
                {board.map((r, i) => (
                  <li key={r.user.id} className={r.user.id === user.id ? 'me' : ''}>
                    <span className="rank">#{i + 1}</span>
                    {/* Name and photo show for everyone; a private profile still opens as private. */}
                    <Link href={`/u/${r.user.username}`} className="pwho">
                      <Avatar name={r.user.name} image={r.user.image} username={r.user.username} size={32} />
                      <b className="pname">{r.user.name || r.user.username}</b>
                    </Link>
                    <span className="score">
                      {r.n}/{c.goal}
                      {r.completedAt && <Icon name="award" title="Completed" />}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
