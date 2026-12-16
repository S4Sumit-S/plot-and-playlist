import Link from 'next/link';
import Icon from '@/components/Icon';
import AdminNav from '@/components/admin/AdminNav';
import ReportActions from '@/components/admin/ReportActions';
import { requireStaff } from '@/lib/session';
import { listReports, openReportCount } from '@/services/community';
import { timeAgo } from '@/components/profile/time';

export const metadata = { title: 'Reports · Admin' };
export const dynamic = 'force-dynamic';

const TABS = [
  ['OPEN', 'Open'],
  ['ACTIONED', 'Dealt with'],
  ['DISMISSED', 'Dismissed'],
];

function Preview({ r }) {
  const t = r.target;
  if (!t) return <p className="muted">This was deleted.</p>;
  if (r.targetType === 'post')
    return (
      <Link href={`/community/p/${t.id}`} className="rprev">
        <b>{t.heading}</b>
        {t.body && <span>{t.body.slice(0, 280)}</span>}
        <small>
          Post by @{t.author}
          {t.isHidden && ' · hidden'}
        </small>
      </Link>
    );
  if (r.targetType === 'comment')
    return (
      <Link href={`/community/p/${t.postId}#c-${t.id}`} className="rprev">
        <span>{t.body.slice(0, 280)}</span>
        <small>
          Comment by @{t.author}
          {t.isHidden && ' · hidden'}
        </small>
      </Link>
    );
  return (
    <Link href={`/u/${t.username}`} className="rprev">
      <b>
        {t.name} (@{t.username})
      </b>
      {t.bio && <span>{t.bio}</span>}
      <small>Member{t.isBanned && ' · suspended'}</small>
    </Link>
  );
}

export default async function ReportsPage({ searchParams }) {
  const me = await requireStaff();
  const sp = await searchParams;
  const status = TABS.some(([k]) => k === sp.status) ? sp.status : 'OPEN';
  const [reports, open] = await Promise.all([listReports(me, status), openReportCount()]);
  return (
    <div className="wrap admin">
      <AdminNav active="/admin/reports" role={me.role} openReports={open} />
      <div className="sec-head" style={{ margin: '0 0 16px' }}>
        <h1 className="h2" style={{ fontSize: 38 }}>
          Reports <small className="count">{open} open</small>
        </h1>
      </div>
      <p className="muted" style={{ marginBottom: 14 }}>
        Members report posts, comments and accounts here. Hiding a post or comment removes it for everyone
        except its author and moderators, and closes its reports. To suspend an account, use Admin → Users.
      </p>
      <nav className="tabs" style={{ marginBottom: 16 }} aria-label="Report status">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={k === 'OPEN' ? '/admin/reports' : `/admin/reports?status=${k}`}
            className={`pill ${status === k ? 'on' : ''}`}
            aria-current={status === k ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {reports.length === 0 ? (
        <div className="panel box muted">
          {status === 'OPEN' ? 'No open reports. All quiet!' : 'Nothing here yet.'}
        </div>
      ) : (
        <ul className="reportlist">
          {reports.map((r) => (
            <li key={r.id} className="panel">
              <div className="rhead">
                <span className="tagp">{r.targetType}</span>
                <small className="muted">
                  Reported by @{r.reporter.username} · {timeAgo(r.createdAt)}
                </small>
              </div>
              <p className="rreason">
                <Icon name="eyeoff" /> {r.reason}
              </p>
              <Preview r={r} />
              <ReportActions report={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
