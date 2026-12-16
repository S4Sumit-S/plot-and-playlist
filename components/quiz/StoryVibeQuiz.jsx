'use client';
import { Fragment, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import TitleCard from '@/components/TitleCard';
import { QUESTIONS, cleanAnswers, answeredCount } from '@/lib/quiz';
import { finishQuiz, savePicksAsPlaylist } from '@/app/quiz/actions';
import { track } from '@/lib/analytics';
import { RecoList } from '@/components/analytics/Track';

const STORE = 'storyVibeAnswers';
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE) || 'null');
  } catch {
    return null;
  }
};
const write = (a) => {
  try {
    localStorage.setItem(STORE, JSON.stringify(a));
  } catch {
    /* private browsing: answers just aren't remembered */
  }
};

export default function StoryVibeQuiz({ resume, profileHref, welcome = false, exitHref = '/' }) {
  const router = useRouter();
  // Every visit starts with a blank quiz; your saved vibe only changes when you finish again.
  const [answers, setAnswers] = useState(() => cleanAnswers({}));
  const [step, setStep] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const started = useRef(false);

  // A visitor who signed up from the results comes back here with ?resume=1: their answers were kept
  // in this browser, so finish the quiz with them (this time saving them to the new account).
  useEffect(() => {
    const stored = read();
    if (resume && stored && answeredCount(cleanAnswers(stored))) finish(cleanAnswers(stored));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = QUESTIONS[step];
  const chosen = answers[q?.key] || [];

  const toggle = (v) => {
    if (!started.current) {
      started.current = true;
      track('quiz_start');
    }
    setError(null);
    const next = { ...answers, [q.key]: chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v] };
    setAnswers(next);
    write(next);
  };

  function finish(a = answers) {
    setError(null);
    start(async () => {
      try {
        const r = await finishQuiz(a);
        setResult(r);
        track('quiz_complete', { vibe: r.vibe?.name });
        if (r.saved) write(a);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        setError('Something went wrong working out your picks. Please try again.');
      }
    });
  }
  // Close (×) and "Skip the quiz": go back where you came from, or to exitHref after signing up.
  const exit = () => {
    let fromSite = false;
    try {
      const ref = new URL(document.referrer);
      fromSite =
        ref.origin === window.location.origin && !/^\/(signup|login|quiz|reset-password)/.test(ref.pathname);
    } catch {
      /* no referrer */
    }
    if (fromSite && !welcome && window.history.length > 1) router.back();
    else router.push(exitHref);
  };
  const closeButton = (
    <button type="button" className="quiz-x" onClick={exit} aria-label="Close the quiz" title="Close">
      <Icon name="x" />
    </button>
  );
  const welcomeBanner = welcome && (
    <div className="quiz-welcome">
      <span>
        <b>You’re in!</b> Answer six quick questions and we’ll fill in your profile and pick stories for you.
        Or skip it for now: you can take it any time from your profile.
      </span>
      <button type="button" className="btn btn-p btn-sm" onClick={exit}>
        Skip the quiz <Icon name="arrowR" />
      </button>
    </div>
  );

  const next = () => {
    if (step < QUESTIONS.length - 1) return setStep(step + 1);
    if (!answeredCount(answers)) return setError('Pick at least one answer so we know what you like.');
    finish();
  };

  if (result)
    return (
      <div className="quiz results">
        {closeButton}
        <div className="qmain">
          <div className="prog">
            All done!
            <span className="bar">
              <i style={{ width: '100%' }} />
            </span>
            <small>
              <Icon name="check" />
            </small>
          </div>
          <div className="vibe">
            <span className="vibe-ic">
              <Icon name={result.vibe.icon} />
            </span>
            <div>
              <small>Your Story Vibe</small>
              <h2>{result.vibe.name} ✦</h2>
              <p>{result.vibe.summary}</p>
              {result.vibe.loves.length > 0 && (
                <div className="chips">
                  {result.vibe.loves.map((l) => (
                    <span key={l} className="chip">
                      {l}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          {result.saved && (
            <p className="ok">✓ Saved to your profile. Your For You page now uses these answers.</p>
          )}
          {!result.signedIn && (
            <div className="vibe-cta">
              <b>Want to keep your vibe?</b> Create a free account and we’ll save it, and keep finding stories
              for you.
              <Link className="btn btn-p btn-sm" href="/signup?callbackUrl=%2Fquiz%3Fresume%3D1">
                Save my vibe
              </Link>
            </div>
          )}
          <h3 className="h2" style={{ marginTop: 24, fontSize: 26 }}>
            Here’s where we’d start
          </h3>
          {result.picks.length ? (
            <RecoList list="quiz_picks" count={result.picks.length}>
              <div className="mini-list quizpicks">
                {result.picks.map((t) => (
                  <div key={t.id}>
                    <TitleCard title={t} />
                    <small className="why-pick">{t.reason}</small>
                  </div>
                ))}
              </div>
            </RecoList>
          ) : (
            <p>No exact matches. Try choosing a few more options.</p>
          )}
          <div className="qfoot">
            <button
              type="button"
              className="link"
              style={{ color: 'var(--ink)' }}
              onClick={() => {
                setResult(null);
                started.current = false;
                setStep(0);
                setAnswers(cleanAnswers({}));
              }}
            >
              <Icon name="arrowL" /> Retake quiz
            </button>
            <span className="sp" />
            {result.signedIn && (
              <Link className="link" href={profileHref} style={{ color: 'var(--ink)' }}>
                View my profile
              </Link>
            )}
            {result.picks.length > 0 &&
              (result.signedIn ? (
                <button
                  type="button"
                  className="btn btn-l"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await savePicksAsPlaylist(
                        result.picks.map((p) => p.id),
                        result.vibe.name.replace(/^The /, ''),
                      );
                      if (r?.error) setError(r.error);
                    })
                  }
                >
                  <Icon name="plus" /> Save as playlist
                </button>
              ) : null)}
            <Link
              className="btn btn-p"
              href={result.signedIn ? '/for-you' : '/signup?callbackUrl=%2Fquiz%3Fresume%3D1'}
            >
              {result.signedIn ? 'See all my picks' : 'Create an account'} <Icon name="arrowR" />
            </Link>
          </div>
          {error && <p className="err">{error}</p>}
        </div>
      </div>
    );

  return (
    <>
      {welcomeBanner}
      <div className="quiz">
        {closeButton}
        <aside className="steps" aria-label="Questions">
          {QUESTIONS.map((s, i) => (
            <button
              key={s.key}
              type="button"
              className={`step ${i === step ? 'on' : ''} ${i !== step && answers[s.key]?.length ? 'done' : ''}`}
              onClick={() => setStep(i)}
              aria-current={i === step ? 'step' : undefined}
            >
              <span className="n">
                {i !== step && answers[s.key]?.length ? <Icon name="check" /> : i + 1}
              </span>
              <span className="t">{s.step}</span>
            </button>
          ))}
          <div className="steps-art" aria-hidden>
            <Icon name="film" />
          </div>
        </aside>
        <div className="qmain">
          <div className="prog">
            Question {step + 1} of {QUESTIONS.length}
            <span className="bar">
              <i style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
            </span>
            <small>~ {Math.max(1, Math.ceil((QUESTIONS.length - step) / 6))} min</small>
          </div>
          <h2>{q.question}</h2>
          <p style={{ fontSize: 17, marginTop: 4 }}>Choose all that apply.</p>
          <div className="opts" role="group" aria-label={q.question}>
            {q.options.map(([v, label, icon]) => (
              <button
                key={v}
                type="button"
                className={`opt ${chosen.includes(v) ? 'on' : ''}`}
                aria-pressed={chosen.includes(v)}
                onClick={() => toggle(v)}
              >
                <span className="cb">{chosen.includes(v) && <Icon name="check" />}</span>
                <Icon name={icon} />
                <span className="optl">
                  {label.split(' & ').map((part, i) => (
                    <Fragment key={i}>
                      {i > 0 && (
                        <>
                          {' '}
                          &amp;
                          <br />
                        </>
                      )}
                      {part}
                    </Fragment>
                  ))}
                </span>
              </button>
            ))}
          </div>
          {error && <p className="err">{error}</p>}
          <div className="qfoot">
            {step > 0 ? (
              <button
                type="button"
                className="link"
                style={{ color: 'var(--ink)' }}
                onClick={() => setStep(step - 1)}
              >
                <Icon name="arrowL" /> Back
              </button>
            ) : (
              <Link className="link" style={{ color: 'var(--ink)' }} href={profileHref || '/'}>
                <Icon name="arrowL" /> Back
              </Link>
            )}
            <span className="sp" />
            <button type="button" className="link" onClick={next} disabled={pending}>
              Skip this question
            </button>
            <button type="button" className="btn btn-p" onClick={next} disabled={pending}>
              {pending ? 'Finding stories…' : step === QUESTIONS.length - 1 ? 'See my picks' : 'Next'}{' '}
              <Icon name="arrowR" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
