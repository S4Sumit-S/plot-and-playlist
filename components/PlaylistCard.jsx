import Link from 'next/link';
import Icon from './Icon';
import { ICON_PATHS } from './icon-paths';

const typeLabel = { Book: 'Books', Movie: 'Movies', Series: 'Series' };
export const kindsText = (types = []) =>
  types
    .map((t) => typeLabel[t])
    .join(', ')
    .replace(/, ([^,]*)$/, ' & $1');

/** A playlist tile: gradient, line drawing, name and how many titles. */
export default function PlaylistCard({ playlist, showOwner = false }) {
  const kinds = kindsText(playlist.types);
  return (
    <Link className="plc" href={`/playlists/${playlist.id}`} style={{ background: playlist.background }}>
      <svg
        className="art"
        viewBox="0 0 24 24"
        style={{ stroke: '#fff', fill: 'none' }}
        aria-hidden
        dangerouslySetInnerHTML={{
          __html: Object.hasOwn(ICON_PATHS, playlist.art) ? ICON_PATHS[playlist.art] : ICON_PATHS.play,
        }}
      />
      {!playlist.isPublic && (
        <span className="plc-lock" title="Private">
          <Icon name="lock" />
        </span>
      )}
      <h3>
        {playlist.name}
        {playlist.icon && (
          <span style={{ color: '#ff8fa3' }}>
            {' '}
            <Icon name={playlist.icon} />
          </span>
        )}
      </h3>
      <small>
        {playlist.count} {playlist.count === 1 ? 'Title' : 'Titles'}
        {kinds && ` · ${kinds}`}
        {playlist.likes > 0 && ` · ♥ ${playlist.likes}`}
      </small>
      {showOwner && playlist.ownerUsername && (
        <small className="plc-by">by {playlist.ownerName || playlist.ownerUsername}</small>
      )}
    </Link>
  );
}
