import { requireAdmin } from '@/lib/session';
import AdminNav from '@/components/admin/AdminNav';
import TitleForm from '@/components/admin/TitleForm';
import { GENRE_LABELS } from '@/services/catalog';
import { ALL_MOTIFS, FONTS } from '@/lib/cover-palette';
import { saveTitle } from '../../actions';

export const metadata = { title: 'Add title · Admin' };

export default async function NewTitle() {
  await requireAdmin();
  return (
    <div className="wrap admin">
      <AdminNav active="/admin/titles/new" />
      <h1 className="h2" style={{ fontSize: 38, marginBottom: 16 }}>
        Add a title
      </h1>
      <TitleForm
        action={saveTitle.bind(null, null)}
        initial={{
          title: '',
          creator: '',
          type: 'BOOK',
          genres: [],
          primaryGenre: 'drama',
          color1: '#7a1530',
          color2: '#3a0d1d',
          coverFont: 'f-serif',
          coverMotif: 'book',
        }}
        genres={Object.entries(GENRE_LABELS)}
        fonts={FONTS}
        motifs={ALL_MOTIFS}
      />
    </div>
  );
}
