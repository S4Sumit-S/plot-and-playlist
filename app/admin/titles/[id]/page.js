import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/session';
import AdminNav from '@/components/admin/AdminNav';
import Notice from '@/components/admin/Notice';
import TitleForm from '@/components/admin/TitleForm';
import DeleteTitle from '@/components/admin/DeleteTitle';
import SubmitButton from '@/components/admin/SubmitButton';
import Icon from '@/components/Icon';
import { GENRE_LABELS } from '@/services/catalog';
import { getTitleForEdit } from '@/services/admin-catalog';
import { ALL_MOTIFS, FONTS } from '@/lib/cover-palette';
import { saveTitle, removeTitle, fetchDetails } from '../../actions';

export const metadata = { title: 'Edit title · Admin' };
export const dynamic = 'force-dynamic';

export default async function EditTitle({ params, searchParams }) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const t = await getTitleForEdit(id);
  if (!t) notFound();

  const ok =
    (sp.saved && 'Saved. The site shows the change straight away.') ||
    (sp.imported && 'Imported. Check the genres and details, then save if you change anything.') ||
    (sp.exists && 'This title is already in the catalog, so here it is.') ||
    (sp.fetched && 'Fetched new details from Open Library / TMDB.') ||
    (sp.nothingnew && 'Looked it up, but there was nothing new to fill in.');
  const error =
    (sp.error === 'confirm' && 'Tick the confirmation box to delete.') ||
    (sp.error === 'lookup' &&
      `Lookup failed: ${String(sp.msg || 'check your connection or TMDB key').slice(0, 120)}`);

  return (
    <div className="wrap admin">
      <AdminNav active="/admin/titles" />
      <div className="sec-head" style={{ margin: '0 0 12px' }}>
        <h1 className="h2" style={{ fontSize: 34 }}>
          Edit: {t.title}
        </h1>
        <span className="sp" />
        <Link className="link" href={`/title/${t.slug}`}>
          View on site <Icon name="arrowR" />
        </Link>
      </div>
      <p className="hint" style={{ marginTop: -6 }}>
        Address: /title/{t.slug}
        {t.sourceKey ? ` · Source: ${t.sourceKey}` : ''}
        {t.metadataSyncedAt ? ` · Last looked up ${t.metadataSyncedAt.toLocaleDateString('en-GB')}` : ''}
      </p>
      <Notice ok={ok} error={error} />

      <form action={fetchDetails.bind(null, t.id)} className="fetchbar">
        <span>
          Fill empty fields (cover, synopsis, year) from {t.type === 'BOOK' ? 'Open Library' : 'TMDB'}. To
          replace a cover, clear its address, save, then fetch.
        </span>
        <SubmitButton className="btn btn-l btn-sm" busy="Looking up…">
          <Icon name="sparkle" /> Fetch details now
        </SubmitButton>
      </form>

      <TitleForm
        action={saveTitle.bind(null, t.id)}
        initial={{
          ...t,
          color1: t.coverColors?.[0] || '#7a1530',
          color2: t.coverColors?.[1] || '#3a0d1d',
          coverFont: t.coverFont || 'f-serif',
          coverMotif: t.coverMotif || 'book',
        }}
        genres={Object.entries(GENRE_LABELS)}
        fonts={FONTS}
        motifs={ALL_MOTIFS}
      />
      <DeleteTitle action={removeTitle.bind(null, t.id)} title={t.title} />
    </div>
  );
}
