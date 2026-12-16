import PeoplePage from '@/components/profile/PeoplePage';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Followers' };

export default async function Page({ params }) {
  return <PeoplePage username={(await params).username} which="followers" />;
}
