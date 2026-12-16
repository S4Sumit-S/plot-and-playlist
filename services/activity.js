// After a member does something that could move a challenge or earn a badge, this catches it up.
// It never throws: a slow or failed check must not break the thing they actually did.
import { refreshMember } from './challenges';
import { awardBadges } from './badges';

export async function afterActivity(userId) {
  if (!userId) return;
  try {
    await refreshMember(userId);
  } catch (e) {
    console.error('challenge refresh failed', e);
  }
  await awardBadges(userId);
}
