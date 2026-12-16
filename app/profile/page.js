import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'My Profile' };

const TABS = new Set(['lists', 'playlists', 'posts', 'history', 'reviews', 'badges', 'settings']);

// "My Profile" always goes to your public profile address, e.g. /u/sumit (keeping ?tab=…)
export default async function ProfilePage({ searchParams }) {
  const user = await requireUser('/profile');
  const { tab } = await searchParams;
  redirect(`/u/${user.username}${TABS.has(tab) ? `?tab=${tab}` : ''}`);
}
