import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';
import { getCurrentUser, isStaff } from '@/lib/session';
import { getUserByUsername, visibility } from '@/services/profiles';
import { listPeople } from '@/services/community';

/** Followers / Following list for a profile. Private profiles keep these to themselves. */
export default async function PeoplePage({ username, which }) {
  const [user, viewer] = await Promise.all([getUserByUsername(username), getCurrentUser()]);
  if (!user || (user.isBanned && !isStaff(viewer))) notFound();
  const { canSeeLibrary } = visibility(user, viewer);
  if (!canSeeLibrary) notFound();
  const people = await listPeople(user.id, which, viewer);
  const name = user.name || user.username;
  return (
    <div className="wrap narrow">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href={`/u/${user.username}`}>
          <Icon name="arrowL" /> {name}
        </Link>
      </nav>
      <h1 className="pagetitle">
        <Icon name="users" /> {which === 'followers' ? `${name}'s followers` : `${name} follows`}
      </h1>
      <div className="tabs" style={{ marginBottom: 14 }}>
        <Link className={`pill ${which === 'followers' ? 'on' : ''}`} href={`/u/${user.username}/followers`}>
          Followers
        </Link>
        <Link className={`pill ${which === 'following' ? 'on' : ''}`} href={`/u/${user.username}/following`}>
          Following
        </Link>
      </div>
      {people.length === 0 ? (
        <div className="panel box muted">
          {which === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
        </div>
      ) : (
        <ul className="panel peoplelist" style={{ marginBottom: 50 }}>
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/u/${p.username}`} className="pwho">
                <Avatar name={p.name} image={p.image} username={p.username} />
                <span>
                  <b>{p.name || p.username}</b>
                  <small className="muted" style={{ display: 'block' }}>
                    @{p.username}
                  </small>
                </span>
              </Link>
              {viewer?.id !== p.id && (
                <FollowButton
                  userId={p.id}
                  username={p.username}
                  following={p.followed}
                  signedIn={Boolean(viewer)}
                  small
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
