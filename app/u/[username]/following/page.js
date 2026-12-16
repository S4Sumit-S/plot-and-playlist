import PeoplePage from '@/components/profile/PeoplePage';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Following' };

export default async function Page({ params }) {
  return <PeoplePage username={(await params).username} which="following" />;
}
