import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import PlaylistCard, { kindsText } from '@/components/PlaylistCard';
import { ICON_PATHS } from '@/components/icon-paths';
import PlaylistItems from '@/components/playlists/PlaylistItems';
import PlaylistForm from '@/components/playlists/PlaylistForm';
import DeletePlaylist from '@/components/playlists/DeletePlaylist';
import { LikeButton, ShareButton, FeatureToggle } from '@/components/playlists/PlaylistActions';
import { getCurrentUser } from '@/lib/session';
import { themeFor } from '@/lib/playlist-themes';
import { getPlaylist, listPlaylists } from '@/services/playlists';
import { updatePlaylistAction, deletePlaylistAction } from '../actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const p = await getPlaylist(id, await getCurrentUser());
  if (!p) return { title: 'Playlist not found' };
  return {
    title: `${p.name} · Playlist`,
    description: p.description || `${p.count} titles curated by ${p.ownerName || p.ownerUsername}.`,
    robots: p.isPublic ? undefined : { index: false },
  };
}

export default async function PlaylistPage({ params, searchParams }) {
  const [{ id }, sp, viewer] = await Promise.all([params, searchParams, getCurrentUser()]);
  const p = await getPlaylist(id, viewer);
  if (!p) notFound();
  const editing = sp.edit === '1';
  if (editing && !p.canEdit) redirect(`/playlists/${id}`);
  const more = (await listPlaylists({ scope: 'owner', ownerId: p.ownerId, limit: 5 }))
    .filter((x) => x.id !== p.id)
    .slice(0, 4);
  const kinds = kindsText(p.types);

  return (
    <>
      <section className="plhead" style={{ background: p.background }}>
        <svg
          className="plhead-art"
          viewBox="0 0 24 24"
          aria-hidden
          dangerouslySetInnerHTML={{
            __html: Object.hasOwn(ICON_PATHS, p.art) ? ICON_PATHS[p.art] : ICON_PATHS.play,
          }}
        />
        <div className="wrap plhead-in">
          <div className="crumb">
            <Link href="/playlists">Playlists</Link> / <span>{p.name}</span>
          </div>
          <div className="plchips">
            {p.featured && (
              <span className="plchip">
                <Icon name="sparkle" /> Featured
              </span>
            )}
            {!p.isPublic && (
              <span className="plchip">
                <Icon name="lock" /> Private
              </span>
            )}
          </div>
          <h1>{p.name}</h1>
          {p.description && <p className="pldesc">{p.description}</p>}
          <div className="plmeta">
            <Link href={`/u/${p.ownerUsername}`} className="plowner">
              <Avatar name={p.ownerName} image={p.ownerImage} username={p.ownerUsername} size={30} />
              {p.ownerName || p.ownerUsername}
            </Link>
            <span>
              {p.count} {p.count === 1 ? 'title' : 'titles'}
              {kinds && ` · ${kinds}`}
            </span>
          </div>
          <div className="plbtns">
            <LikeButton
              id={p.id}
              liked={p.liked}
              likes={p.likes}
              signedIn={Boolean(viewer)}
              isOwner={p.isOwner}
            />
            <ShareButton isPublic={p.isPublic} />
            {p.canEdit && !editing && (
              <Link className="btn btn-o btn-sm" href={`/playlists/${p.id}?edit=1`}>
                <Icon name="edit" /> Edit details
              </Link>
            )}
            {p.canFeature && <FeatureToggle id={p.id} featured={p.featured} isPublic={p.isPublic} />}
          </div>
        </div>
      </section>

      <div className="wrap plbody">
        {sp.created && (
          <p className="ok toast" role="status">
            ✓ Playlist created. Add titles from any title page with “Add to Playlist”.
          </p>
        )}
        {sp.saved && (
          <p className="ok toast" role="status">
            ✓ Playlist saved.
          </p>
        )}
        {editing ? (
          <div className="pledit">
            <section className="panel box">
              <h2 className="h2">Edit playlist</h2>
              <PlaylistForm
                action={updatePlaylistAction.bind(null, p.id)}
                initial={{
                  name: p.name,
                  description: p.description,
                  theme: themeFor(p.background),
                  isPublic: p.isPublic,
                }}
                submitLabel="Save changes"
                canPublish={Boolean(viewer?.emailVerified)}
              >
                <Link className="linkbtn" href={`/playlists/${p.id}`}>
                  Cancel
                </Link>
              </PlaylistForm>
            </section>
            <DeletePlaylist action={deletePlaylistAction.bind(null, p.id)} name={p.name} />
          </div>
        ) : (
          <section className="panel box">
            <PlaylistItems
              playlistId={p.id}
              items={p.items.map(({ titleId, note, title }) => ({ titleId, note, title }))}
              canEdit={p.canEdit}
            />
          </section>
        )}

        {more.length > 0 && !editing && (
          <section style={{ margin: '34px 0 50px' }}>
            <h2 className="h2" style={{ marginBottom: 14 }}>
              More from {p.isOwner ? 'you' : p.ownerName || p.ownerUsername}
            </h2>
            <div className="pl-grid">
              {more.map((x) => (
                <PlaylistCard key={x.id} playlist={x} />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
