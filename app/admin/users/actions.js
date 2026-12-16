'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/session';
import { getUserById, setRole, setBanned, countAdmins } from '@/services/profiles';

const input = z.object({
  userId: z.string().min(1),
  back: z.string().startsWith('/admin/users').default('/admin/users'),
});
/** Back to the list with a message code (the page picks the wording; nothing is copied from the address). */
const withMsg = (back, key, value, extra = {}) => {
  const url = new URL(back, 'http://x');
  for (const k of ['ok', 'error', 'u', 'r']) url.searchParams.delete(k);
  url.searchParams.set(key, value);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  return `${url.pathname}${url.search}`;
};

async function target(formData) {
  const admin = await requireAdmin();
  const { userId, back } = input.parse({
    userId: formData.get('userId'),
    back: formData.get('back') || undefined,
  });
  const user = await getUserById(userId);
  if (!user) redirect(withMsg(back, 'error', 'gone'));
  return { admin, user, back };
}

export async function changeRole(formData) {
  const { admin, user, back } = await target(formData);
  const role = z.enum(['USER', 'MODERATOR', 'ADMIN']).parse(formData.get('role'));
  if (user.role === 'ADMIN' && role !== 'ADMIN' && (await countAdmins()) <= 1)
    redirect(withMsg(back, 'error', 'last-admin'));
  if (user.id === admin.id && role !== 'ADMIN') redirect(withMsg(back, 'error', 'own-role'));
  await setRole(user.id, role);
  revalidatePath('/admin/users');
  redirect(withMsg(back, 'ok', 'role', { u: user.username, r: role.toLowerCase() }));
}

export async function toggleSuspend(formData) {
  const { admin, user, back } = await target(formData);
  if (user.id === admin.id) redirect(withMsg(back, 'error', 'self-suspend'));
  if (!user.isBanned && user.role === 'ADMIN') redirect(withMsg(back, 'error', 'admin-suspend'));
  await setBanned(user.id, !user.isBanned);
  revalidatePath('/', 'layout');
  redirect(withMsg(back, 'ok', user.isBanned ? 'restored' : 'suspended', { u: user.username }));
}
