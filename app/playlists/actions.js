'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { afterActivity } from '@/services/activity';
import { getCurrentUser } from '@/lib/session';
import { queueEvent } from '@/lib/analytics-server';
import {
  createPlaylist,
  updatePlaylist,
  deletePlaylist,
  addTitle,
  removeTitle,
  moveTitle,
  setNote,
  toggleLike,
  setFeatured,
} from '@/services/playlists';
import { hit } from '@/services/rate-limit';

// A generous cap on how fast one account can make changes, so scripts can't hammer the database.
const BUSY = { error: 'You’re making a lot of changes very quickly. Please wait a few minutes.' };
const tooBusy = async (user, kind) => !(await hit(`${kind}:${user.id}`, 300, 10 * 60)).ok;

const signIn = { error: 'Log in to use playlists.', signIn: true };
const idSchema = z.string().min(1).max(64);

function formInput(formData) {
  return {
    name: String(formData.get('name') || ''),
    description: String(formData.get('description') || ''),
    theme: formData.get('theme') || undefined,
    isPublic: formData.get('isPublic') === 'on',
  };
}

/** Create dialog (useActionState). Goes to the new playlist, unless it was made from a title page. */
export async function createPlaylistAction(_prev, formData) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?callbackUrl=/playlists');
  if (await tooBusy(user, 'playlist')) return { errors: { form: BUSY.error }, n: Date.now() };
  const titleId = formData.get('titleId');
  const values = formInput(formData);
  const result = await createPlaylist(user, values, { titleIds: titleId ? [String(titleId)] : [] });
  if (result.errors) return { errors: result.errors, values, n: Date.now() };
  await afterActivity(user.id);
  revalidatePath('/playlists');
  if (formData.get('stay') === '1')
    return {
      ok: true,
      playlist: { id: result.playlist.id, name: result.playlist.name, isPublic: result.playlist.isPublic },
      n: Date.now(),
    };
  await queueEvent('playlist_create', 'playlists_page');
  redirect(`/playlists/${result.playlist.id}?created=1`);
}

export async function updatePlaylistAction(id, _prev, formData) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=/playlists/${id}`);
  if (await tooBusy(user, 'playlist')) return { errors: { form: BUSY.error }, n: Date.now() };
  const values = formInput(formData);
  const result = await updatePlaylist(idSchema.parse(id), user, values);
  if (result.errors) return { errors: result.errors, values, n: Date.now() };
  revalidatePath(`/playlists/${id}`);
  redirect(`/playlists/${id}?saved=1`);
}

export async function deletePlaylistAction(id) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (await tooBusy(user, 'playlist')) return { errors: { form: BUSY.error }, n: Date.now() };
  await deletePlaylist(idSchema.parse(id), user);
  revalidatePath('/playlists');
  redirect('/playlists?deleted=1');
}

/** Add or remove a title (Add to Playlist menu on title pages). */
export async function setTitleInPlaylist(playlistId, titleId, on) {
  const user = await getCurrentUser();
  if (!user) return signIn;
  if (await tooBusy(user, 'playlist')) return BUSY;
  const id = idSchema.parse(playlistId);
  const t = idSchema.parse(titleId);
  const result = on ? await addTitle(id, user, t) : await removeTitle(id, user, t);
  revalidatePath(`/playlists/${id}`);
  return result;
}

export async function moveItemAction(playlistId, titleId, to) {
  const user = await getCurrentUser();
  if (!user) return signIn;
  if (await tooBusy(user, 'playlist')) return BUSY;
  const result = await moveTitle(idSchema.parse(playlistId), user, idSchema.parse(titleId), to);
  revalidatePath(`/playlists/${playlistId}`);
  return result;
}

export async function noteAction(playlistId, titleId, note) {
  const user = await getCurrentUser();
  if (!user) return signIn;
  if (await tooBusy(user, 'playlist')) return BUSY;
  const result = await setNote(
    idSchema.parse(playlistId),
    user,
    idSchema.parse(titleId),
    z
      .string()
      .max(400)
      .parse(note ?? ''),
  );
  revalidatePath(`/playlists/${playlistId}`);
  return result;
}

export async function likeAction(playlistId, like) {
  const user = await getCurrentUser();
  if (!user) return signIn;
  if (await tooBusy(user, 'playlist')) return BUSY;
  return toggleLike(idSchema.parse(playlistId), user, Boolean(like));
}

export async function featureAction(playlistId, featured) {
  const user = await getCurrentUser();
  if (!user) return signIn;
  if (await tooBusy(user, 'playlist')) return BUSY;
  const result = await setFeatured(idSchema.parse(playlistId), user, Boolean(featured));
  revalidatePath(`/playlists/${playlistId}`);
  revalidatePath('/');
  return result;
}
