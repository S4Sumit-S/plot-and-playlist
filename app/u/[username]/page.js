import { cache } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { getCurrentUser, isStaff } from '@/lib/session';
import { getUserByUsername, visibility, profileStats } from '@/services/profiles';
import Overview from '@/components/profile/Overview';
import ListsTab from '@/components/profile/ListsTab';
import HistoryTab from '@/components/profile/HistoryTab';
import ReviewsTab from '@/components/profile/ReviewsTab';
import BadgesTab from '@/components/profile/BadgesTab';
import SettingsTab from '@/components/profile/SettingsTab';
import PlaylistsTab from '@/components/profile/PlaylistsTab';
import PostsTab from '@/components/profile/PostsTab';
import FollowButton from '@/components/FollowButton';
import ReportDialog from '@/components/community/ReportDialog';
import { followCounts, isFollowing } from '@/services/community';

export const dynamic = 'force-dynamic';

const TABS = [
  ['overview', 'Overview', 'home'],
  ['lists', 'My Lists', 'bookmark'],
  ['playlists', 'Playlists', 'play'],
  ['posts', 'Posts', 'msg'],
  ['history', 'Watch & Read History', 'clock'],
  ['reviews', 'Reviews', 'star'],
  ['badges', 'Badges', 'award'],
  ['settings', 'Settings', 'gear'],
];

// Shared by the page and its title (metadata), so the account is only looked up once per request.
const load = cache(async (username) => {
  const [user, viewer] = await Promise.all([getUserByUsername(username), getCurrentUser()]);
  if (!user || (user.isBanned && !isStaff(viewer))) return null;
  return { user, viewer };
});

export async function generateMetadata({ params }) {
  const data = await load((await params).username);
  if (!data) return { title: 'Profile not found' };
  const { user } = data;
  return {
    title: `${user.name || user.username} (@${user.username})`,
    description: user.isPrivate
      ? 'A private profile on The Plot & Playlist.'
      : user.bio || `${user.name}'s books, movies and series.`,
    robots: user.isPrivate ? { index: false } : undefined,
  };
}

export default async function ProfilePage({ params, searchParams }) {
  const data = await load((await params).username);
  if (!data) notFound();
  const { user, viewer } = data;
  const sp = await searchParams;
  const { isOwner, canSeeLibrary } = visibility(user, viewer);
  const tabs = TABS.filter(([k]) => k !== 'settings' || isOwner);
  let tab = tabs.some(([k]) => k === sp.tab) ? sp.tab : 'overview';
  if (!canSeeLibrary) tab = 'private';
  const [stats, counts, following] = await Promise.all([
    canSeeLibrary ? profileStats(user.id) : null,
    followCounts(user.id),
    viewer && !isOwner ? isFollowing(viewer.id, user.id) : false,
  ]);
  const first = (user.name || user.username).split(' ')[0];
  const base = `/u/${user.username}`;

  return (
    <>
      <section className="hero phero">
        <div className="bg" style={{ backgroundImage: 'url(/img/profile.jpg)' }} />
        <div className="in" style={{ padding: '40px 40px 150px 120px' }}>
          <h1>
            <Icon name="user" />
            <span>
              {isOwner ? 'My' : `${first}'s`} <span className="uline accent">Story</span>
            </span>
          </h1>
          <p className="sub">
            {isOwner
              ? 'Everything you read, watch and love, in one place.'
              : `The books, movies and series ${first} is into.`}
          </p>
        </div>
      </section>

      <div className="wrap">
        {sp.saved && (
          <p className="ok toast" role="status">
            ✓ {Object.hasOwn(SAVED, String(sp.saved)) ? SAVED[sp.saved] : 'Saved.'}
          </p>
        )}
        {Object.hasOwn(ERRORS, String(sp.error)) && (
          <p className="err toast" role="alert">
            {ERRORS[sp.error]}
          </p>
        )}
        <div className={`profile ${tab === 'overview' ? '' : 'wide'}`}>
          <aside className="panel pcard">
            <div className="ph-wrap">
              <div className="ph">
                <Avatar name={user.name} image={user.image} username={user.username} size={158} />
              </div>
              {isOwner && (
                <Link className="camb" href={`${base}?tab=settings#photo`} aria-label="Change photo">
                  <Icon name="cam" />
                </Link>
              )}
            </div>
            <h2>{user.name || user.username}</h2>
            <p className="muted">
              @{user.username}
              {user.role !== 'USER' && <span className="rolechip">{user.role.toLowerCase()}</span>}
            </p>
            {user.isPrivate && (
              <p className="privchip">
                <Icon name="eyeoff" /> Private profile
              </p>
            )}
            {user.isBanned && <p className="privchip ban">Suspended</p>}
            <p className="followrow">
              {canSeeLibrary ? (
                <>
                  <Link href={`${base}/followers`}>
                    <b>{counts.followers}</b> follower{counts.followers === 1 ? '' : 's'}
                  </Link>
                  <Link href={`${base}/following`}>
                    <b>{counts.following}</b> following
                  </Link>
                </>
              ) : (
                <span>
                  <b>{counts.followers}</b> follower{counts.followers === 1 ? '' : 's'}
                </span>
              )}
            </p>
            {!isOwner && (
              <div className="followbtn">
                <FollowButton
                  userId={user.id}
                  username={user.username}
                  following={following}
                  signedIn={Boolean(viewer)}
                  small
                />
                {viewer && (
                  <ReportDialog type="user" id={user.id} label="Report" className="btn btn-l btn-sm" />
                )}
              </div>
            )}
            {user.bio && <p className="bio">{user.bio}</p>}
            <p className="muted small">
              {user.location && (
                <>
                  <Icon name="pin" /> {user.location} ·{' '}
                </>
              )}
              Joined {user.createdAt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
            </p>
            {stats && (
              <div className="pstats">
                <div>
                  <b>{stats.books}</b>Books
                </div>
                <div>
                  <b>{stats.movies}</b>Movies
                </div>
                <div>
                  <b>{stats.series}</b>Series
                </div>
              </div>
            )}
            {canSeeLibrary && (
              <nav className="side" aria-label="Profile sections">
                {tabs.map(([k, label, icon]) => (
                  <Link
                    key={k}
                    href={k === 'overview' ? base : `${base}?tab=${k}`}
                    className={tab === k ? 'on' : ''}
                    aria-current={tab === k ? 'page' : undefined}
                  >
                    <Icon name={icon} /> {label}
                  </Link>
                ))}
              </nav>
            )}
          </aside>

          {tab === 'private' && (
            <section className="panel box privatebox">
              <Icon name="eyeoff" />
              <h2 className="h2">This profile is private</h2>
              <p className="muted">{first} has chosen to keep their lists and history private.</p>
            </section>
          )}
          {tab === 'overview' && <Overview user={user} stats={stats} isOwner={isOwner} base={base} />}
          {tab === 'lists' && <ListsTab user={user} sp={sp} base={base} isOwner={isOwner} />}
          {tab === 'playlists' && (
            <PlaylistsTab
              user={user}
              isOwner={isOwner}
              isStaff={isStaff(viewer)}
              canPublish={Boolean(viewer?.emailVerified)}
            />
          )}
          {tab === 'posts' && (
            <PostsTab
              user={user}
              viewer={viewer ? { id: viewer.id, role: viewer.role } : null}
              isOwner={isOwner}
            />
          )}
          {tab === 'history' && <HistoryTab user={user} />}
          {tab === 'reviews' && <ReviewsTab user={user} isOwner={isOwner} />}
          {tab === 'badges' && <BadgesTab user={user} isOwner={isOwner} />}
          {tab === 'settings' && <SettingsTab user={user} />}
        </div>
      </div>
    </>
  );
}

// Messages are chosen by short codes in the address, never copied from it, so nobody can make a link
// that shows their own text on your site.
const ERRORS = {
  'photo-none': 'Choose a photo first.',
  'photo-big': 'That photo is larger than 5 MB.',
  'photo-type': 'Please upload a JPG, PNG, WebP or GIF image.',
  'photo-bad': 'That file doesn’t look like an image we can read.',
  'photo-slow': 'You’ve changed your photo a lot just now. Please try again later.',
  goal: 'Choose a goal between 1 and 1000 books.',
  'delete-confirm': 'Type your username exactly to confirm.',
  'delete-password': 'That password isn’t right. Your account was not deleted.',
  'delete-slow': 'Too many tries. Please wait a few minutes and try again.',
};

const SAVED = {
  profile: 'Profile saved.',
  photo: 'Photo updated.',
  goal: 'Reading goal saved.',
};
