'use server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/session';
import { hit } from '@/services/rate-limit';
import { saveShelf, removeFromShelf, saveReview, deleteReview } from '@/services/library';
import { afterActivity } from '@/services/activity';

const NEED_SIGN_IN = { error: 'Please sign in first.', signIn: true };
// A generous cap on how fast one account can make changes, so scripts can't hammer the database.
const BUSY = { error: 'You’re making a lot of changes very quickly. Please wait a few minutes.' };
const tooBusy = async (user, kind) => !(await hit(`${kind}:${user.id}`, 300, 10 * 60)).ok;

const titleId = z.string().min(1).max(64);
// Messages we wrote ourselves are shown; anything else (e.g. a database error) gets a plain message.
const OUR_ERRORS = new Set(['Title not found', 'That shelf isn’t available for this title']);
const friendly = (e) => {
  if (OUR_ERRORS.has(e?.message)) return { error: e.message };
  console.error(e);
  return { error: 'Something went wrong. Please try again.' };
};
const date = z.preprocess(
  (v) => (v === '' || v == null ? null : new Date(v)),
  z
    .date()
    .refine(
      (d) => !Number.isNaN(d.getTime()) && d.getFullYear() > 1900 && d <= new Date(Date.now() + 864e5),
      'Invalid date',
    )
    .nullable(),
);
const shelfPatch = z
  .object({
    status: z.enum(['WANT', 'IN_PROGRESS', 'FINISHED', 'DROPPED']).nullable().optional(), // null = remove
    progress: z.number().int().min(0).max(100000).nullable().optional(),
    progressOf: z.number().int().min(1).max(10000).nullable().optional(),
    favourite: z.boolean().optional(),
    startedAt: date.optional(),
    finishedAt: date.optional(),
  })
  .strict();

const plain = (e) =>
  e && {
    status: e.status,
    progress: e.progress,
    progressOf: e.progressOf,
    favourite: e.favourite,
    startedAt: e.startedAt?.toISOString() ?? null,
    finishedAt: e.finishedAt?.toISOString() ?? null,
  };

/** Add / move / update / remove a title on the signed-in user's shelves. */
export async function updateShelf(rawId, patch) {
  const user = await getCurrentUser();
  if (!user) return NEED_SIGN_IN;
  if (await tooBusy(user, 'library')) return BUSY;
  const id = titleId.safeParse(rawId);
  if (!id.success) return { error: 'Title not found' };
  const parsed = shelfPatch.safeParse(patch);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    if (parsed.data.status === null) {
      await removeFromShelf(user.id, id.data);
      return { entry: null };
    }
    const entry = plain(await saveShelf(user.id, id.data, parsed.data));
    await afterActivity(user.id);
    return { entry };
  } catch (e) {
    return friendly(e);
  }
}

const reviewInput = z.object({
  rating: z.number().min(0.5).max(5).multipleOf(0.5),
  body: z.string().trim().max(5000, 'Reviews can be up to 5,000 characters').optional(),
  spoiler: z.boolean().optional(),
});

/** Rate a title (½–5 stars), optionally with review text. */
export async function saveReviewAction(rawId, input) {
  const user = await getCurrentUser();
  if (!user) return NEED_SIGN_IN;
  if (await tooBusy(user, 'library')) return BUSY;
  const id = titleId.safeParse(rawId);
  if (!id.success) return { error: 'Title not found' };
  const parsed = reviewInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  // Written reviews are public, so they need a confirmed email. Star ratings don't.
  if (parsed.data.body?.trim() && !user.emailVerified)
    return {
      error: 'Please confirm your email address to post a written review. Your star rating can be saved now.',
    };
  try {
    await saveReview(user.id, id.data, parsed.data);
    await afterActivity(user.id);
    return { ok: true };
  } catch (e) {
    return friendly(e);
  }
}

/** Remove your rating and review for a title. */
export async function deleteReviewAction(rawId) {
  const user = await getCurrentUser();
  if (!user) return NEED_SIGN_IN;
  if (await tooBusy(user, 'library')) return BUSY;
  const id = titleId.safeParse(rawId);
  if (!id.success) return { error: 'Title not found' };
  await deleteReview(user.id, id.data);
  return { ok: true };
}
