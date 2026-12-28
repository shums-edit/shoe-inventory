// Small helpers: rupee and date formatting, name matching, sizes.

export const $ = (s, r = document) => r.querySelector(s);

export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export const nf2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const rs = (n) =>
  (n < 0 ? '-' : '') + '₹' + (Number.isInteger(n || 0) ? nf : nf2).format(Math.abs(n || 0));

export const pairs = (n) => nf.format(n) + (n === 1 ? ' pair' : ' pairs');

export const clean = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ');

// "Puma 1", "puma1" and "PUMA-1" all give the same key, which is how duplicates are blocked.
export const key = (s) =>
  clean(s)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.+]/gu, '')
    .replace(/^\.+|\.+$/g, '');

// One stock record per category + brand + code + colour. Brand and code may be empty.
export const itemId = (cat, b, c, l) => `${key(cat) || '-'}~${key(b) || '-'}~${key(c) || '-'}~${key(l)}`;

export const plain = (s) => /^[\x20-\x7e\xa0-\xff]*$/.test(s);

// Sizes are labels written by the admin, like "6 to 10", "1/4" or "Oversize".
export const sizeKey = (s) => clean(s);

export const sortSizes = (a) =>
  [...a].sort((x, y) => parseFloat(x) - parseFloat(y) || String(x).localeCompare(y, 'en', { numeric: true }));

export const total = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);

export const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};

export const showDate = (s) =>
  s
    ? new Date(s + 'T00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';

// Time of day from a saved timestamp (Firestore time or milliseconds), like "4:35 PM".
export const clock = (t) => {
  const d = t?.toDate ? t.toDate() : typeof t === 'number' ? new Date(t) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
};

// "28 Dec 2026, 4:35 PM", or just the date when no time was saved.
export const dateTime = (date, t) => showDate(date) + (clock(t) ? ', ' + clock(t) : '');

export const showTime = (t) =>
  t?.toDate
    ? t.toDate().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';

export const sizeText = (o) =>
  sortSizes(Object.keys(o))
    .filter((s) => o[s] > 0)
    .map((s) => `${s}: ${o[s]}`)
    .join(', ');

// How a shoe is named on screen: brand (or code when there is no brand), colour and category.
export const shoe = (i) =>
  `${i.brand || (i.code ? 'Code ' + i.code : 'No brand')}${i.brand && i.code ? ' (' + i.code + ')' : ''}, ${i.colour}${i.category ? ' · ' + i.category : ''}`;

export class Stop extends Error {}

export const stop = (m) => {
  throw new Stop(m);
};
