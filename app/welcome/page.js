import { redirect } from 'next/navigation';

// The old combined sign-up page. Kept so old links still work.
export default async function WelcomePage({ searchParams }) {
  const sp = await searchParams;
  const q = new URLSearchParams();
  if (typeof sp.callbackUrl === 'string') q.set('callbackUrl', sp.callbackUrl);
  redirect(`/login${q.size ? `?${q}` : ''}`);
}
