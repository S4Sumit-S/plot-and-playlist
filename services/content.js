// Home page content. Playlists and community posts both come from the database.
import { listPlaylists, seededPlaylist } from './playlists';

/** Featured playlists (the starter ones plus any staff have featured). */
export async function featuredPlaylists(n = 8) {
  return listPlaylists({ scope: 'featured', limit: n });
}

/** A starter playlist, e.g. starter:p11 = Desi Favourites: { id, titles }. */
export async function starterPlaylist(seedKey) {
  return seededPlaylist(seedKey);
}
