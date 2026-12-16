import { getAvatar } from '@/services/profiles';

// GET /api/avatar/<userId>: a user's profile photo. The ?v= in the address changes with every upload,
// so browsers can keep photos cached for a long time.
export async function GET(_req, { params }) {
  const { userId } = await params;
  const a = await getAvatar(userId);
  if (!a) return new Response('Not found', { status: 404 });
  return new Response(a.data, {
    headers: {
      'Content-Type': a.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
