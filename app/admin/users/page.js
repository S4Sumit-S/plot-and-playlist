import Link from 'next/link';
import { requireAdmin } from '@/lib/session';
import AdminNav from '@/components/admin/AdminNav';
import Notice from '@/components/admin/Notice';
import Avatar from '@/components/Avatar';
import { listUsers } from '@/services/profiles';
import { changeRole, toggleSuspend } from './actions';

export const metadata = { title: 'Users · Admin' };

// Messages are picked by code, so a link can't put its own words on this page.
const ERRORS = {
  gone: 'That account no longer exists.',
  'last-admin': 'You can’t remove the last admin. Make someone else an admin first.',
  'own-role': 'You can’t change your own role. Ask another admin.',
  'self-suspend': 'You can’t suspend yourself.',
  'admin-suspend': 'Change this admin’s role first, then suspend.',
};
function okMessage(sp) {
  const u = /^[a-z0-9_]{1,40}$/.test(String(sp.u)) ? `@${sp.u}` : 'The account';
  if (sp.ok === 'role' && ['user', 'moderator', 'admin'].includes(sp.r)) return `${u} is now ${sp.r}.`;
  if (sp.ok === 'suspended' || sp.ok === 'restored') return `${u} ${sp.ok}.`;
  return null;
}
export const dynamic = 'force-dynamic';

export default async function AdminUsers({ searchParams }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) : '';
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total, pages } = await listUsers({ q, page });
  const qs = (o) => {
    const p = new URLSearchParams({ q, page: String(page), ...o });
    for (const [k, v] of [...p]) if (!v || (k === 'page' && v === '1')) p.delete(k);
    return `/admin/users${p.size ? `?${p}` : ''}`;
  };
  const back = qs({});

  return (
    <div className="wrap admin">
      <AdminNav active="/admin/users" />
      <div className="sec-head" style={{ margin: '0 0 16px' }}>
        <h1 className="h2" style={{ fontSize: 38 }}>
          Users <small className="count">{total}</small>
        </h1>
      </div>
      <Notice ok={okMessage(sp)} error={Object.hasOwn(ERRORS, String(sp.error)) ? ERRORS[sp.error] : null} />

      <form className="afilters" action="/admin/users">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, username or email…"
          aria-label="Search users"
        />
        <button className="btn btn-p btn-sm">Search</button>
        {q && (
          <Link className="link" href="/admin/users">
            Clear
          </Link>
        )}
      </form>

      <div className="panel atable-wrap">
        <table className="atable">
          <thead>
            <tr>
              <th />
              <th>User</th>
              <th>Email</th>
              <th>Joined</th>
              <th>Shelved</th>
              <th>Ratings</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className={u.isBanned ? 'banned' : ''}>
                <td>
                  <Avatar name={u.name} image={u.image} username={u.username} size={36} />
                </td>
                <td>
                  <Link href={`/u/${u.username}`}>
                    <b>{u.name || u.username}</b>
                  </Link>
                  <small className="muted" style={{ display: 'block' }}>
                    @{u.username}
                    {u.isPrivate && ' · private'}
                    {u.id === me.id && ' · you'}
                  </small>
                </td>
                <td>{u.email}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{u.createdAt.toLocaleDateString('en-GB')}</td>
                <td>{u.shelved}</td>
                <td>{u.reviews}</td>
                <td>
                  <form action={changeRole} className="inlineform">
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="back" value={back} />
                    <select name="role" defaultValue={u.role} aria-label={`Role for ${u.username}`}>
                      <option value="USER">User</option>
                      <option value="MODERATOR">Moderator</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                    <button className="btn btn-l btn-sm">Save</button>
                  </form>
                </td>
                <td>
                  <form action={toggleSuspend} className="inlineform">
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="back" value={back} />
                    {u.isBanned && <span className="no">Suspended</span>}
                    {u.id !== me.id && (
                      <button className={`btn btn-sm ${u.isBanned ? 'btn-l' : 'btn-danger'}`}>
                        {u.isBanned ? 'Restore' : 'Suspend'}
                      </button>
                    )}
                  </form>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 30, color: 'var(--muted)' }}>
                  No users match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ marginTop: 12 }}>
        Suspended accounts are signed out, can’t sign in, and their reviews and ratings are hidden until
        restored. Moderators get the same profile visibility as admins; moderation tools arrive in Phase 4.
      </p>
      {pages > 1 && (
        <div className="pager">
          {page > 1 && (
            <Link className="pill" href={qs({ page: String(page - 1) })}>
              ← Previous
            </Link>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link className="pill" href={qs({ page: String(page + 1) })}>
              Next →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
