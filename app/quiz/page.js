import Icon from '@/components/Icon';
import StoryVibeQuiz from '@/components/quiz/StoryVibeQuiz';
import { getCurrentUser } from '@/lib/session';
import { getQuiz } from '@/services/quiz';

export const metadata = { title: 'Discover Your Story Vibe' };
export const dynamic = 'force-dynamic';

export default async function QuizPage({ searchParams }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const saved = user ? await getQuiz(user.id) : null;
  return (
    <section className="quiz-bg">
      <div className="quiz-title">
        <Icon name="book" className="big" />
        <div>
          <h1>
            Discover Your Story <span>Vibe</span> ✦
          </h1>
          <p style={{ fontSize: 18, opacity: 0.9 }} className="uline">
            {sp.welcome && user
              ? `Welcome, ${user.name?.split(' ')[0] || 'reader'}! A few quick questions and we’ll find stories you’ll love.`
              : saved
                ? `Your vibe right now: ${saved.vibe.name}. Answer again to update it.`
                : 'A few quick questions to help us find stories you’ll love.'}
          </p>
        </div>
        <Icon name="film" className="big" />
      </div>
      <StoryVibeQuiz
        resume={sp.resume === '1' && Boolean(user)}
        welcome={sp.welcome === '1' && Boolean(user)}
        exitHref={sp.welcome === '1' ? '/' : user ? `/u/${user.username}` : '/'}
        profileHref={user ? `/u/${user.username}` : '/'}
      />
    </section>
  );
}
