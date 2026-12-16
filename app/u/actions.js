'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/session';
import { changePassword, sessionVersionProof, hasPassword, checkPassword } from '@/services/accounts';
import { hit, peek } from '@/services/rate-limit';
import { refreshSession, signOut } from '@/auth';
import {
  profileInput,
  updateProfile,
  saveAvatar,
  removeAvatar,
  setGoal,
  deleteAccount,
} from '@/services/profiles';

async function me() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?callbackUrl=/profile');
  return user;
}
const back = (username, extra = '') => `/u/${username}?tab=settings${extra}`;

/** Edit name, username, bio, location and privacy. Used with useActionState. */
export async function saveProfile(_prev, formData) {
  const user = await me();
  const values = Object.fromEntries(formData.entries());
  const parsed = profileInput.safeParse(values);
  if (!parsed.success)
    return {
      errors: Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message])),
      values,
      n: Date.now(),
    };
  const problem = await updateProfile(user.id, parsed.data);
  if (problem) return { errors: problem, values, n: Date.now() };
  await refreshSession({});
  revalidatePath('/', 'layout');
  redirect(back(parsed.data.username, '&saved=profile'));
}

const PHOTO_CODES = {
  'Choose a photo first.': 'photo-none',
  'That photo is larger than 5 MB.': 'photo-big',
  'Please upload a JPG, PNG, WebP or GIF image.': 'photo-type',
};

export async function uploadPhoto(formData) {
  const user = await me();
  // Each upload is resized on the server, so keep it to a sensible number.
  if (!(await hit(`photo:${user.id}`, 20, 60 * 60)).ok) redirect(back(user.username, '&error=photo-slow'));
  const problem = await saveAvatar(user.id, formData.get('photo'));
  if (problem) redirect(back(user.username, `&error=${PHOTO_CODES[problem] || 'photo-bad'}`));
  await refreshSession({});
  revalidatePath('/', 'layout');
  redirect(back(user.username, '&saved=photo'));
}

export async function deletePhoto() {
  const user = await me();
  await removeAvatar(user.id);
  await refreshSession({});
  revalidatePath('/', 'layout');
  redirect(back(user.username, '&saved=photo'));
}

export async function saveGoal(formData) {
  const user = await me();
  const parsed = z.coerce
    .number()
    .int()
    .min(0)
    .max(1000)
    .safeParse(formData.get('target') || 0);
  if (!parsed.success) redirect(back(user.username, '&error=goal'));
  await setGoal(user.id, parsed.data);
  redirect(`/u/${user.username}?saved=goal`);
}

export async function removeAccount(formData) {
  const user = await me();
  if (
    String(formData.get('confirm') || '')
      .trim()
      .toLowerCase() !== user.username
  )
    redirect(back(user.username, '&error=delete-confirm'));
  // Deleting can't be undone, so accounts with a password must type it too (a borrowed or stolen
  // session alone isn't enough). Wrong guesses are rate-limited.
  if (await hasPassword(user.id)) {
    const key = `delete:user:${user.id}`;
    if (!(await peek(key, 5)).ok) redirect(back(user.username, '&error=delete-slow'));
    if (!(await checkPassword(user.id, String(formData.get('password') || '')))) {
      await hit(key, 5, 15 * 60);
      redirect(back(user.username, '&error=delete-password'));
    }
  }
  await deleteAccount(user.id);
  await signOut({ redirectTo: '/?deleted=1' });
}

/** Change (or set) your password. Other devices are signed out; this one stays signed in. */
export async function changePasswordAction(_prev, formData) {
  const user = await me();
  const result = await changePassword(user.id, {
    current: String(formData.get('current') || ''),
    next: String(formData.get('next') || ''),
  });
  if (result.errors) return { errors: result.errors, n: Date.now() };
  await refreshSession({
    sessionVersion: result.sessionVersion,
    proof: sessionVersionProof(user.id, result.sessionVersion),
  });
  return { ok: true, n: Date.now() };
}
