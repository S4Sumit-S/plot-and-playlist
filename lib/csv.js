// One spreadsheet cell, safely quoted. Text from outside sources (book titles, authors) that starts
// with = + - @ could run as a formula when the file is opened in Excel, so it gets a leading '.
export const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
