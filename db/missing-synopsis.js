// Lists every title without a synopsis (blank counts as missing) and saves the list to
// missing-synopsis.csv, which opens in Excel.  npm run catalog:missing
import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import pg from 'pg';
import { poolConfig } from './connection.js';
import { csvCell } from '../lib/csv.js';

const pool = new pg.Pool(poolConfig());
try {
  const { rows } = await pool.query(`
    select id, type, title, creator, year, slug
    from titles
    where coalesce(btrim(synopsis), '') = ''
    order by type, title`);
  const label = { BOOK: 'Book', MOVIE: 'Movie', SERIES: 'Series' };
  if (!rows.length) {
    console.log('✔ Every title has a synopsis.');
  } else {
    const counts = rows.reduce((c, r) => ({ ...c, [r.type]: (c[r.type] || 0) + 1 }), {});
    console.log(
      `${rows.length} title${rows.length === 1 ? '' : 's'} without a synopsis: ` +
        Object.entries(counts)
          .map(([t, n]) => `${n} ${label[t] || t}${n === 1 ? '' : t === 'SERIES' ? '' : 's'}`)
          .join(', '),
    );
    console.log('');
    for (const r of rows.slice(0, 40))
      console.log(
        `  ${(label[r.type] || r.type).padEnd(7)} ${r.title}${r.year ? ` (${r.year})` : ''} – ${r.creator || '?'}`,
      );
    if (rows.length > 40) console.log(`  …and ${rows.length - 40} more (all of them are in the file).`);
    const q = csvCell;
    const csv = [
      'Type,Title,Author / Director / Creator,Year,Page,Admin edit',
      ...rows.map((r) =>
        [label[r.type] || r.type, r.title, r.creator, r.year, `/title/${r.slug}`, `/admin/titles/${r.id}`]
          .map(q)
          .join(','),
      ),
    ].join('\r\n');
    writeFileSync('missing-synopsis.csv', '﻿' + csv); // the mark at the start makes Excel read accents correctly
    console.log('');
    console.log('✔ Saved the full list to missing-synopsis.csv (in your project folder).');
  }
} finally {
  await pool.end();
}
