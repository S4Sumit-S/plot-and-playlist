import AuthGate from '@/components/AuthGate';
import CommunityHero from './Hero';

/** What signed-out visitors see on community pages: what they're missing, and a way in. */
export default function CommunityGate({
  callbackUrl = '/community',
  title = 'Log in to join the conversation',
}) {
  return (
    <>
      <CommunityHero sub="A space for fellow story lovers to discuss, discover, recommend and geek out." />
      <div className="wrap" style={{ paddingBottom: 50 }}>
        <AuthGate
          icon="users"
          title={title}
          text="The community is for members: talk about what you’re reading and watching, join clubs, vote in polls, and find people who love the same stories."
          perks={[
            ['msg', 'Post, comment and reply in discussions'],
            ['users', 'Join story clubs and follow other readers'],
            ['chart', 'Run polls and settle the book-vs-screen debates'],
            ['trophy', 'Take on challenges, earn badges and join watch-alongs'],
          ]}
          callbackUrl={callbackUrl}
        />
      </div>
    </>
  );
}
