import Link from 'next/link';
import Icon from '@/components/Icon';
import AdminNav from '@/components/admin/AdminNav';
import ChallengeForm from '@/components/admin/ChallengeForm';
import ChallengeAdminActions from '@/components/admin/ChallengeAdminActions';
import { requireStaff } from '@/lib/session';
import { listChallenges } from '@/services/challenges';
import { openReportCount } from '@/services/community';
import { GENRE_LABELS } from '@/services/catalog';
import { KINDS } from '@/lib/challenge-rules';

export const metadata = { title: 'Challenges · Admin' };
export const dynamic = 'force-dynamic';

const plain = (c) =>
  c && {
    id: c.id,
    name: c.name,
    description: c.description,
    kind: c.kind,
    goal: c.goal,
    unit: c.unit,
    types: c.types,
    genre: c.genre,
    needsRating: c.needsRating,
    dailyCap: c.dailyCap,
    durationDays: c.durationDays,
    startsAt: c.startsAt ? new Date(c.startsAt).toISOString() : null,
    endsAt: c.endsAt ? new Date(c.endsAt).toISOString() : null,
    icon: c.icon,
    background: c.background,
    isHidden: c.isHidden,
  };

export default async function AdminChallengesPage({ searchParams }) {
  const me = await requireStaff('/admin/challenges');
  const sp = await searchParams;
  const [all, open] = await Promise.all([listChallenges(me, { includeHidden: true }), openReportCount()]);
  const editing = typeof sp.edit === 'string' ? all.find((c) => c.id === sp.edit) : null;
  const creating = sp.new === '1';
  const genres = Object.entries(GENRE_LABELS).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <div className="wrap admin">
      <AdminNav active="/admin/challenges" role={me.role} openReports={open} />
      <div className="sec-head">
        <h1 className="h2" style={{ fontSize: 38 }}>
          Challenges
        </h1>
        {!creating && !editing && (
          <Link className="btn btn-p" href="/admin/challenges?new=1">
            <Icon name="plus" /> New challenge
          </Link>
        )}
      </div>
      <p className="muted">
        Progress is worked out from what members log, so challenges need no upkeep. Changing a challenge’s
        rules re-counts everyone in it.
      </p>
      {(creating || editing) && (
        <ChallengeForm key={editing?.id || 'new'} challenge={plain(editing)} genres={genres} />
      )}
      <div className="panel box">
        <table className="atable">
          <thead>
            <tr>
              <th>Challenge</th>
              <th>Counts</th>
              <th>People</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {all.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/community/challenges/${c.slug}`}>
                    <b>{c.name}</b>
                  </Link>
                  {c.isHidden && <span className="evchip off">Hidden</span>}
                  {c.phase === 'ended' && <span className="evchip">Ended</span>}
                  {c.phase === 'upcoming' && <span className="evchip">Upcoming</span>}
                </td>
                <td>
                  <small>
                    {c.goal} {c.unit} · {KINDS[c.kind]?.label}
                    {c.genre ? ` · ${GENRE_LABELS[c.genre] || c.genre}` : ''}
                  </small>
                </td>
                <td>{c.participants}</td>
                <td>
                  <ChallengeAdminActions id={c.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
