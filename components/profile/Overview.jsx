import Link from 'next/link';
import Icon from '@/components/Icon';
import Cover from '@/components/Cover';
import { listShelf } from '@/services/library';
import { favouriteGenres, recentActivity, getGoal, booksFinishedThisYear } from '@/services/profiles';
import { progressPercent, progressText, goalPace, goalMessage, shelfLabel } from '@/lib/shelf-rules';
import BadgePreview from './BadgePreview';
import { timeAgo } from './time';
import { getQuiz } from '@/services/quiz';
import StoryVibeSection from './StoryVibeSection';
import { recommendFor } from '@/services/recommend';

const up = (t) => t.type.toUpperCase();

function MiniRow({ items, empty }) {
  if (!items.length) return <p className="muted empty">{empty}</p>;
  return (
    <div className="minirow">
      {items.map((e) => (
        <Link key={e.titleId} href={`/title/${e.title.slug}`} className="mini" title={e.title.title}>
          <Cover title={e.title} small favourite={e.favourite} />
          <span>{e.title.title}</span>
        </Link>
      ))}
    </div>
  );
}

export default async function Overview({ user, stats, isOwner, base }) {
  const year = new Date().getFullYear();
  const [current, wants, favs, genres, activity, goal, done, quiz, picks] = await Promise.all([
    listShelf(user.id, { status: 'IN_PROGRESS' }),
    listShelf(user.id, { status: 'WANT' }),
    listShelf(user.id, { favourite: true }),
    favouriteGenres(user.id),
    recentActivity(user.id),
    getGoal(user.id, year),
    booksFinishedThisYear(user.id, year),
    getQuiz(user.id),
    isOwner ? recommendFor(user.id, { limit: 6 }) : null,
  ]);
  const pace = goal ? goalPace(goal.target, done) : null;
  const you = isOwner ? 'You' : (user.name || user.username).split(' ')[0];

  return (
    <>
      <div className="pmain">
        <section className="panel box">
          <h2 className="h2">{isOwner ? 'My' : 'Their'} Story Stats</h2>
          <div className="stats4">
            {[
              ['book', stats.books, 'Books read'],
              ['film', stats.movies, 'Movies watched'],
              ['tv', stats.series, 'Series finished'],
              ['star', stats.ratings, 'Ratings & reviews'],
            ].map(([icon, n, label]) => (
              <div className="stat" key={label}>
                <Icon name={icon} />
                <div>
                  <b>{n}</b>
                  <small>{label}</small>
                </div>
              </div>
            ))}
          </div>
        </section>

        <StoryVibeSection user={user} isOwner={isOwner} quiz={quiz} activityGenres={genres} picks={picks} />

        <section className="panel box">
          <h2 className="h2">Currently Into</h2>
          {current.length ? (
            <div className="cur">
              {current.slice(0, 3).map((e) => (
                <Link key={e.titleId} href={`/title/${e.title.slug}`}>
                  <Cover title={e.title} small />
                  <div>
                    <span className="lab">{shelfLabel(e.title.type, 'IN_PROGRESS')}</span>
                    <b>{e.title.title}</b>
                    <small className="muted">{e.title.creator}</small>
                    <div className="pbar">
                      <span>
                        <i style={{ width: `${progressPercent(e, up(e.title))}%` }} />
                      </span>
                      {progressText(e, up(e.title))}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="muted empty">
              {isOwner ? (
                <>
                  Nothing in progress. Open any title and choose <b>Reading</b> or <b>Watching</b>.
                </>
              ) : (
                'Nothing in progress right now.'
              )}
            </p>
          )}
        </section>

        <section className="panel box">
          <div className="boxhead">
            <h2 className="h2">All-Time Favourites</h2>
            {favs.length > 8 && (
              <Link href={`${base}?tab=lists&fav=1`} className="linkbtn">
                See all {favs.length}
              </Link>
            )}
          </div>
          <MiniRow items={favs.slice(0, 8)} empty="Tap the heart on any title to add it here." />
        </section>

        <section className="panel box">
          <div className="boxhead">
            <h2 className="h2">Up Next</h2>
            {wants.length > 8 && (
              <Link href={`${base}?tab=lists&shelf=WANT`} className="linkbtn">
                See all {wants.length}
              </Link>
            )}
          </div>
          <MiniRow items={wants.slice(0, 8)} empty="Titles saved as Want to Read / Watch appear here." />
        </section>
      </div>

      <div className="rcol">
        <section className="panel box">
          <h2 className="h2">{year} Reading Goal</h2>
          {goal ? (
            <div className="goal">
              <p>
                <b className="big">{done}</b> of {goal.target} books
              </p>
              <div className="pbar">
                <span>
                  <i style={{ width: `${pace.percent}%` }} />
                </span>
                {pace.percent}%
              </div>
              <p className={`muted small ${pace.diff >= 0 ? 'ahead' : 'behind'}`}>
                {goalMessage(goal.target, done)}
              </p>
            </div>
          ) : (
            <p className="muted empty">
              {isOwner ? 'Set a goal for how many books to read this year.' : 'No goal set.'}
            </p>
          )}
          {isOwner && (
            <Link href={`${base}?tab=settings#goal`} className="linkbtn">
              {goal ? 'Change goal' : 'Set a goal'}
            </Link>
          )}
        </section>

        <BadgePreview user={user} base={base} isOwner={isOwner} />

        <section className="panel box">
          <h2 className="h2">Recent Activity</h2>
          {activity.length ? (
            activity.map((a, i) => (
              <div className="act" key={i}>
                <span className="ic">
                  <Icon
                    name={
                      a.kind === 'shelf'
                        ? a.favourite
                          ? 'heart'
                          : 'bookmark'
                        : a.kind === 'review'
                          ? 'msg'
                          : 'star'
                    }
                  />
                </span>
                <div>
                  {a.kind === 'shelf' && (
                    <>
                      {you} marked <Link href={`/title/${a.title.slug}`}>{a.title.title}</Link> as{' '}
                      <b>{shelfLabel(a.title.type, a.status)}</b>
                    </>
                  )}
                  {a.kind !== 'shelf' && (
                    <>
                      {you} {a.kind === 'review' ? 'reviewed' : 'rated'}{' '}
                      <Link href={`/title/${a.title.slug}${a.kind === 'review' ? '#reviews' : ''}`}>
                        {a.title.title}
                      </Link>{' '}
                      <b>{a.rating}★</b>
                    </>
                  )}
                </div>
                <small>{timeAgo(a.at)}</small>
              </div>
            ))
          ) : (
            <p className="muted empty">No activity yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
