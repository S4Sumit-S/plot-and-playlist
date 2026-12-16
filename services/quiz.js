// Saved Story Vibe answers (one set per member).
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { cleanAnswers, answeredCount, storyVibe } from '@/lib/quiz';

const Q = schema.quizProfiles;

export async function getQuiz(userId) {
  const [row] = await db.select().from(Q).where(eq(Q.userId, userId));
  if (!row) return null;
  const answers = cleanAnswers(row.answers);
  return { answers, vibe: storyVibe(answers), updatedAt: row.updatedAt };
}

/** Saves answers (replacing earlier ones). Returns false if nothing was answered. */
export async function saveQuiz(userId, raw) {
  const answers = cleanAnswers(raw);
  if (!answeredCount(answers)) return false;
  await db
    .insert(Q)
    .values({ userId, answers })
    .onConflictDoUpdate({ target: Q.userId, set: { answers, updatedAt: new Date() } });
  return true;
}

export async function clearQuiz(userId) {
  await db.delete(Q).where(eq(Q.userId, userId));
}
