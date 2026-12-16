import Link from 'next/link';
import Icon from '@/components/Icon';
import Cover from '@/components/Cover';
import { GENRE_LABELS } from '@/services/catalog';
import { genreHref } from '@/lib/genres';
import { optionLabel } from '@/lib/quiz';

/**
 * The profile's Story Vibe: the quiz result, favourite genres (from the quiz and from what they finish and
 * rate), moods and loves, and, for the owner, a few picks with a link to the full For You page.
 */
export default function StoryVibeSection({ user, isOwner, quiz, activityGenres, picks }) {
  const first = (user.name || user.username).split(' ')[0];
  const genres = [...new Set([...(quiz?.answers.genres || []), ...activityGenres])]
    .filter((g) => GENRE_LABELS[g])
    .slice(0, 8);
  const moods = (quiz?.answers.mood || []).map((m) => optionLabel('mood', m));
  const loves = quiz?.vibe.loves || [];
  const formats = (quiz?.answers.format || []).map((f) => optionLabel('format', f));
  const showPicks = picks?.taste.signals > 0 && picks.picks.length > 0;

  if (!quiz && !genres.length && !isOwner) return null;

  return (
    <section className="panel pvibe2" aria-labelledby="pvibe-h">
      <div className="pv-head">
        <span className="pv-ic">
          <Icon name={quiz?.vibe.icon || 'sparkle'} />
        </span>
        <div className="pv-title">
          <small>{isOwner ? 'Your Story Vibe' : `${first}’s Story Vibe`}</small>
          <h2 id="pvibe-h">{quiz ? quiz.vibe.name : isOwner ? 'Discover your Story Vibe' : 'Story Vibe'}</h2>
          <p>
            {quiz
              ? quiz.vibe.summary
              : isOwner
                ? 'Answer six quick questions and we’ll work out your taste and pick stories for you.'
                : `${first} hasn’t taken the Story Vibe quiz yet.`}
          </p>
        </div>
        {isOwner && (
          <Link className="btn btn-o btn-sm pv-retake" href="/quiz">
            <Icon name={quiz ? 'refresh' : 'sparkle'} /> {quiz ? 'Retake quiz' : 'Take the quiz'}
          </Link>
        )}
      </div>

      <div className="pv-body">
        {(genres.length > 0 || moods.length > 0 || loves.length > 0) && (
          <div className="pv-groups">
            {genres.length > 0 && (
              <div className="pv-group">
                <h3>Favourite genres</h3>
                <div className="chips">
                  {genres.map((g) => (
                    <Link key={g} className="chip" href={genreHref(g)}>
                      <Icon name="heart" /> {GENRE_LABELS[g]}
                    </Link>
                  ))}
                </div>
              </div>
            )}
            {moods.length > 0 && (
              <div className="pv-group">
                <h3>In the mood for</h3>
                <div className="chips">
                  {moods.map((m) => (
                    <span key={m} className="chip">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {loves.length > 0 && (
              <div className="pv-group">
                <h3>Loves</h3>
                <div className="chips">
                  {loves.map((l) => (
                    <span key={l} className="chip">
                      {l}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {formats.length > 0 && (
              <div className="pv-group">
                <h3>Favourite formats</h3>
                <div className="chips">
                  {formats.map((f) => (
                    <span key={f} className="chip">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {showPicks && (
          <div className="pv-picks">
            <div className="boxhead">
              <h3>You might like</h3>
              <Link href="/for-you" className="linkbtn">
                See all picks <Icon name="arrowR" />
              </Link>
            </div>
            <div className="pv-grid">
              {picks.picks.map(({ title, reason }) => (
                <Link key={title.id} href={`/title/${title.slug}`} className="pv-pick" title={title.title}>
                  <Cover title={title} small />
                  <b>{title.title}</b>
                  <small>{reason}</small>
                </Link>
              ))}
            </div>
            <Link href="/for-you" className="btn btn-p pv-more">
              See more on For You <Icon name="arrowR" />
            </Link>
          </div>
        )}
        {isOwner && !showPicks && !genres.length && (
          <p className="muted">
            Your favourite genres and picks will appear here once you take the quiz, or shelve and rate a few
            titles.
          </p>
        )}
      </div>
    </section>
  );
}
