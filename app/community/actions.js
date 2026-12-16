'use server';
// Everything members do in the community goes through here. Each action checks who is signed in;
// the service functions then check what that person is allowed to do.
import { revalidatePath } from 'next/cache';
import { ZodError } from 'zod';
import { getCurrentUser } from '@/lib/session';
import * as community from '@/services/community';
import { markAllRead } from '@/services/notifications';
import { afterActivity } from '@/services/activity';
import { awardBadges } from '@/services/badges';
import * as challenges from '@/services/challenges';
import * as events from '@/services/events';
import * as screenVotes from '@/services/screen-votes';

const NEED_SIGN_IN = { error: 'Please sign in first.', signIn: true };

/** Runs `fn` for the signed-in member and turns failures into a friendly { error }. */
async function run(fn) {
  const user = await getCurrentUser();
  if (!user) return NEED_SIGN_IN;
  try {
    return (await fn(user)) ?? { ok: true };
  } catch (e) {
    if (e instanceof ZodError) return { error: e.issues[0]?.message || 'Please check what you entered.' };
    if (e?.expose) return { error: e.message };
    console.error(e);
    return { error: 'Something went wrong. Please try again.' };
  }
}

export async function createPostAction(input) {
  return run(async (user) => {
    const post = await community.createPost(user, input);
    await afterActivity(user.id);
    revalidatePath('/community', 'layout');
    return { id: post.id };
  });
}

export async function updatePostAction(id, input) {
  return run(async (user) => {
    await community.updatePost(user, id, input);
    revalidatePath('/community', 'layout');
    return { id };
  });
}

export async function deletePostAction(id) {
  return run(async (user) => {
    await community.deletePost(user, id);
    revalidatePath('/community', 'layout');
  });
}

export async function commentAction(postId, input) {
  return run(async (user) => {
    const c = await community.addComment(user, postId, input);
    await afterActivity(user.id);
    revalidatePath(`/community/p/${postId}`);
    revalidatePath('/community/events/[id]', 'page');
    return { id: c.id };
  });
}

export async function deleteCommentAction(id, postId) {
  return run(async (user) => {
    await community.deleteComment(user, id);
    if (typeof postId === 'string' && /^[\w-]{1,64}$/.test(postId)) revalidatePath(`/community/p/${postId}`);
  });
}

export const likePostAction = async (id, on) => run((user) => community.setPostLike(user, id, Boolean(on)));
export const likeCommentAction = async (id, on) =>
  run((user) => community.setCommentLike(user, id, Boolean(on)));
export const saveAction = async (id, on) => run((user) => community.setSaved(user, id, Boolean(on)));
export const voteAction = async (pollId, optionId) =>
  run(async (user) => ({ poll: await community.votePoll(user, pollId, optionId || null) }));

export async function clubAction(clubId, join) {
  return run(async (user) => {
    const r = await community.setMembership(user, clubId, Boolean(join));
    revalidatePath('/community', 'layout');
    return r;
  });
}

export async function followAction(userId, on) {
  return run(async (user) => {
    const r = await community.setFollow(user, userId, Boolean(on));
    if (on) await awardBadges(String(userId));
    revalidatePath('/u/[username]', 'page');
    return r;
  });
}

export const reportAction = async (input) => run((user) => community.report(user, input));

export async function markAllReadAction() {
  return run(async (user) => {
    await markAllRead(user.id);
  });
}

// ── Moderators and admins ──
export async function hideAction(type, id, hidden) {
  return run(async (user) => {
    await community.setHidden(user, type, id, Boolean(hidden));
    revalidatePath('/community', 'layout');
    revalidatePath('/admin/reports');
  });
}

export async function resolveReportAction(reportId, status) {
  return run(async (user) => {
    await community.resolveReport(user, reportId, status);
    revalidatePath('/admin/reports');
  });
}

// ── Challenges, events and Book vs Screen ──
export async function joinChallengeAction(challengeId, join) {
  return run(async (user) => {
    const r = await challenges.setJoined(user, challengeId, Boolean(join));
    if (join) await afterActivity(user.id);
    revalidatePath('/community', 'layout');
    return r;
  });
}

export async function rsvpAction(eventId, on) {
  return run(async (user) => {
    const r = await events.setRsvp(user, eventId, Boolean(on));
    if (on) await awardBadges(user.id);
    revalidatePath('/community', 'layout');
    return r;
  });
}

export async function screenVoteAction(linkId, side) {
  return run(async (user) => {
    const tally = await screenVotes.castVote(user, linkId, side || null);
    if (side) await awardBadges(user.id);
    return { tally };
  });
}

// Staff: events and challenges
export async function saveEventAction(id, input) {
  return run(async (user) => {
    const e = id ? await events.updateEvent(user, id, input) : await events.createEvent(user, input);
    revalidatePath('/community', 'layout');
    revalidatePath('/admin/events');
    return { id: e.id };
  });
}

export async function hostControlAction(id, action, minutes) {
  return run(async (user) => {
    const r = await events.hostControl(user, id, action, minutes);
    revalidatePath('/community', 'layout');
    revalidatePath('/admin/events');
    return r;
  });
}

export async function openStageAction(stageId) {
  return run(async (user) => {
    await events.openStageNow(user, stageId);
    revalidatePath('/community', 'layout');
  });
}

export async function cancelEventAction(id, cancelled) {
  return run(async (user) => {
    await events.setCancelled(user, id, Boolean(cancelled));
    revalidatePath('/community', 'layout');
    revalidatePath('/admin/events');
  });
}

export async function deleteEventAction(id) {
  return run(async (user) => {
    await events.deleteEvent(user, id);
    revalidatePath('/community', 'layout');
    revalidatePath('/admin/events');
  });
}

export async function saveChallengeAction(id, input) {
  return run(async (user) => {
    const c = id
      ? await challenges.updateChallenge(user, id, input)
      : await challenges.createChallenge(user, input);
    revalidatePath('/community', 'layout');
    revalidatePath('/admin/challenges');
    return { id: c.id, slug: c.slug };
  });
}

export async function deleteChallengeAction(id) {
  return run(async (user) => {
    await challenges.deleteChallenge(user, id);
    revalidatePath('/community', 'layout');
    revalidatePath('/admin/challenges');
  });
}
