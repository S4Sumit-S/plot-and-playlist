import PlaylistCard from '@/components/PlaylistCard';
import CreatePlaylistButton from '@/components/playlists/CreatePlaylistButton';
import { listPlaylists } from '@/services/playlists';

export default async function PlaylistsTab({ user, isOwner, isStaff, canPublish = true }) {
  const list = await listPlaylists({
    scope: 'owner',
    ownerId: user.id,
    includePrivate: isOwner || isStaff,
    limit: 120,
  });
  return (
    <section className="panel box pmain">
      <div className="boxhead">
        <h2 className="h2">
          Playlists <small className="muted">· {list.length}</small>
        </h2>
        {isOwner && (
          <CreatePlaylistButton
            signedIn
            canPublish={canPublish}
            className="btn btn-l btn-sm"
            label="New playlist"
          />
        )}
      </div>
      {list.length ? (
        <div className="pl-grid" style={{ marginTop: 16 }}>
          {list.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </div>
      ) : (
        <p className="muted empty">
          {isOwner ? 'Create a playlist to group stories by mood or theme.' : 'No public playlists yet.'}
        </p>
      )}
    </section>
  );
}
