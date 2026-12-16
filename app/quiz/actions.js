'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/session';
import { cleanAnswers, storyVibe } from '@/lib/quiz';
import { saveQuiz } from '@/services/quiz';
import { recommendFromAnswers, buildTaste } from '@/services/recommend';
import { createPlaylist } from '@/services/playlists';
import { queueEvent } from '@/lib/analytics-server';

/** Light version of a title for the browser. */
const card = ({ title: t, reason }) => ({
  id: t.id,
  slug: t.slug,
  title: t.title,
  creator: t.creator,
  type: t.type,
  year: t.year,
  rating: t.rating,
  colors: t.colors,
  font: t.font,
  motif: t.motif,
  coverUrl: t.coverUrl,
  genres: t.genres,
  reason,
});

/** Works out your vibe and picks; saves the answers if you're signed in. */
export async function finishQuiz(raw) {
  const answers = cleanAnswers(raw);
  const user = await getCurrentUser();
  let saved = false;
  let exclude = new Set();
  if (user) {
    saved = await saveQuiz(user.id, answers);
    exclude = (await buildTaste(user.id)).seen;
    revalidatePath('/for-you');
  }
  const picks = await recommendFromAnswers(answers, { limit: 12, exclude });
  return { vibe: storyVibe(answers), picks: picks.map(card), saved, signedIn: Boolean(user) };
}

/** "Save as playlist" on the results. */
export async function savePicksAsPlaylist(titleIds, vibeName) {
  const user = await getCurrentUser();
  if (!user) redirect('/signup?callbackUrl=%2Fquiz%3Fresume%3D1');
  const ids = z.array(z.string().max(64)).max(50).parse(titleIds);
  const name = z.string().max(40).catch('').parse(vibeName);
  const result = await createPlaylist(
    user,
    {
      name: name ? `${name} Picks` : 'My Story Vibe Picks',
      description: 'Picked for me by the Story Vibe quiz.',
      theme: 'rose',
      isPublic: false,
    },
    { titleIds: ids },
  );
  if (result.errors) return { error: result.errors.form || result.errors.name };
  await queueEvent('playlist_create', 'quiz');
  redirect(`/playlists/${result.playlist.id}?created=1`);
}
