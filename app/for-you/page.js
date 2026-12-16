import Link from 'next/link';
import Icon from '@/components/Icon';
import TitleCard from '@/components/TitleCard';
import RowSection from '@/components/RowSection';
import ForYouPrompt from '@/components/ForYouPrompt';
import { getCurrentUser } from '@/lib/session';
import { storyVibe } from '@/lib/quiz';
import { recommendFor, scoreTitles, becauseYouLoved } from '@/services/recommend';
import { RecoList } from '@/components/analytics/Track';

export const metadata = { title: 'For You' };
export const dynamic = 'force-dynamic';

export default async function ForYouPage() {
  const user = await getCurrentUser();
  let content;
  if (!user) {
    content = <ForYouPrompt signedIn={false} />;
  } else {
    const { taste, picks } = await recommendFor(user.id, { limit: 18 });
    if (!taste.signals) content = <ForYouPrompt signedIn />;
    else {
      const seed = `${user.id}:${new Date().toISOString().slice(0, 10)}`;
      const shown = new Set(picks.map((p) => p.title.id));
      const notShown = (list) => list.map((p) => p.title).filter((t) => !shown.has(t.id));
      const [loved, books, series, movies] = await Promise.all([
        becauseYouLoved(taste),
        scoreTitles(taste, { seed, type: 'Book', limit: 24 }),
        scoreTitles(taste, { seed, type: 'Series', limit: 24 }),
        scoreTitles(taste, { seed, type: 'Movie', limit: 24 }),
      ]);
      const vibe = taste.hasQuiz ? storyVibe(taste.answers) : null;
      content = (
        <>
          {vibe && (
            <div className="fyvibe panel">
              <span className="fyprompt-ic">
                <Icon name={vibe.icon} />
              </span>
              <div>
                <small>Your Story Vibe</small>
                <b>{vibe.name}</b>
                <p className="muted">{vibe.summary}</p>
              </div>
              <Link className="btn btn-l btn-sm" href="/quiz">
                <Icon name="refresh" /> Retake
              </Link>
            </div>
          )}
          {!vibe && (
            <p className="muted fynote">
              Based on what you’ve shelved and rated. <Link href="/quiz">Take the Story Vibe quiz</Link> to
              sharpen your picks.
            </p>
          )}
          <h2 className="h2 fyh">Top picks for you</h2>
          <RecoList list="for_you_top" count={picks.length}>
            <div className="cards fygrid">
              {picks.map(({ title, reason }) => (
                <div key={title.id}>
                  <TitleCard title={title} />
                  <small className="why-pick">{reason}</small>
                </div>
              ))}
            </div>
          </RecoList>
          {loved.map(({ source, items }) => (
            <RecoList key={source.id} list="because_you_loved" count={items.length}>
              <RowSection
                title={`Because you loved ${source.title}`}
                icon="heart"
                items={items}
                href={`/title/${source.slug}`}
                linkText="See it"
              />
            </RecoList>
          ))}
          {[
            ['books', 'Books for you', 'book', books],
            ['series', 'Series for you', 'tv', series],
            ['movies', 'Movies for you', 'film', movies],
          ].map(([key, label, icon, list]) => {
            const items = notShown(list).slice(0, 14);
            return (
              <RecoList key={key} list={`for_you_${key}`} count={items.length}>
                <RowSection title={label} icon={icon} items={items} />
              </RecoList>
            );
          })}
          <p className="muted fynote" style={{ marginTop: 30 }}>
            Picks refresh daily. Titles already on your shelves or rated are left out. The more you rate, the
            better they get.
          </p>
        </>
      );
    }
  }

  return (
    <>
      <section className="hero phero" style={{ minHeight: 260 }}>
        <div className="bg" style={{ backgroundImage: 'url(/img/welcome.jpg)' }} />
        <div className="in" style={{ padding: '40px 40px 80px 120px' }}>
          <h1 style={{ fontSize: 58 }}>
            <Icon name="heart" />
            <span>
              Picked <span className="uline accent">For You</span>
            </span>
          </h1>
          <p className="sub" style={{ marginTop: 12 }}>
            Stories chosen from your Story Vibe, your shelves and your ratings.
          </p>
        </div>
      </section>
      <div className="wrap fywrap">{content}</div>
    </>
  );
}
