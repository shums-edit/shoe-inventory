// "Download backup": one zip with inventory, sales, purchases, staff and history as CSV files.

import { getDocs, orderBy, query } from '../../firebase/firebase.js';
import { C } from '../core/database.js';
import { billMath, discOf } from '../data/bill-actions.js';
import { shoe, sizeText, sortSizes, showDate, showTime, stop, today, total } from '../core/helpers.js';
import { HIDDEN_LOGINS } from '../config/hidden-logins.js';
import { toCsv } from './csv.js';

const all = async (name, field) => (await getDocs(query(C(name), orderBy(field)))).docs.map((d) => d.data());
const text = (o) => sizeText(o || {});

export async function downloadBackup() {
  if (!window.JSZip) stop('The zip tool has not loaded yet. Check the internet and try again.');
  const [items, sales, purchases, users, history] = await Promise.all([
    getDocs(C('items')).then((s) => s.docs.map((d) => d.data())),
    all('sales', 'createdAt'),
    all('purchases', 'createdAt'),
    getDocs(C('users')).then((s) => s.docs.map((d) => d.data())),
    all('history', 'at'),
  ]);
  const sizes = sortSizes(new Set(items.flatMap((i) => Object.keys(i.sizes))));
  const zip = new window.JSZip();

  zip.file(
    'inventory.csv',
    toCsv(
      [
        'Category',
        'Brand',
        'Code',
        'Colour',
        'Pairs left',
        'Purchased',
        'Sold',
        'Last cost',
        ...sizes.map((s) => 'Size ' + s),
      ],
      items
        .filter((i) => i.purchased > 0)
        .sort(
          (a, b) =>
            (a.brand || '').localeCompare(b.brand || '', 'en', { numeric: true }) ||
            a.colour.localeCompare(b.colour),
        )
        .map((i) => [
          i.category || '',
          i.brand,
          i.code,
          i.colour,
          i.total,
          i.purchased,
          i.sold,
          i.lastCost,
          ...sizes.map((s) => i.sizes[s] ?? ''),
        ]),
    ),
  );

  zip.file(
    'sales.csv',
    toCsv(
      [
        'Bill no',
        'Bill date',
        'Client',
        'Phone',
        'Address',
        'Client GSTIN',
        'Status',
        'Shoes',
        'Pairs sold',
        'Pairs returned',
        'Shoes total',
        'Discount',
        'Discount details',
        'GST %',
        'GST type',
        'GST amount',
        'Bill total',
        'Paid',
        'Balance due',
        'To refund',
        'Payments',
        'Made by',
        'Cancelled by',
      ],
      sales.map((b) => {
        const m = billMath(b.lines, b.gst, discOf(b)),
          cancelled = b.status === 'cancelled';
        return [
          b.billNo,
          showDate(b.date),
          b.client.name,
          b.client.phone,
          b.client.address,
          b.client.gstin,
          cancelled ? 'Cancelled' : 'Active',
          b.lines
            .map(
              (l) =>
                `${shoe(l)}: ${text(l.sizes)} at ${l.rate}${total(l.ret) ? ` (returned ${text(l.ret)})` : ''}`,
            )
            .join('; '),
          b.qty,
          b.lines.reduce((a, l) => a + total(l.ret), 0),
          m.sub,
          m.disc,
          m.applied
            .map(
              (d) =>
                `${d.target === 'all' ? 'All items' : d.target}: ${d.amount}${d.note ? ' (' + d.note + ')' : ''}`,
            )
            .join('; '),
          b.gst.on ? b.gst.rate : '',
          b.gst.on ? (b.gst.inter ? 'IGST' : 'CGST + SGST') : '',
          m.tax,
          cancelled ? 0 : b.net,
          b.paid,
          b.due,
          b.refund,
          b.payments
            .map(
              (p) =>
                `${showDate(p.date)} ${p.amount < 0 ? 'refund ' : ''}${p.mode} ${p.amount} by ${p.byName}`,
            )
            .join('; '),
          b.byName,
          b.cancelledBy || '',
        ];
      }),
    ),
  );

  zip.file(
    'purchases.csv',
    toCsv(
      [
        'Purchase date',
        'Category',
        'Brand',
        'Code',
        'Colour',
        'Sizes',
        'Pairs',
        'Price per pair',
        'Amount',
        'Note',
        'Entered by',
        'Entered on',
      ],
      purchases.map((p) => [
        showDate(p.date),
        p.category || '',
        p.brand,
        p.code,
        p.colour,
        text(p.sizes),
        p.qty,
        p.price,
        p.amount,
        p.note,
        p.byName,
        showTime(p.createdAt),
      ]),
    ),
  );

  const hidden = HIDDEN_LOGINS.map((x) => x.toLowerCase());
  zip.file(
    'staff.csv',
    toCsv(
      ['Name', 'Email', 'Role'],
      users
        .filter((u) => u.active && !hidden.includes(String(u.email).toLowerCase()))
        .map((u) => [u.name, u.email, u.role === 'admin' ? 'Admin' : 'Staff']),
    ),
  );

  zip.file(
    'history.csv',
    toCsv(
      ['Date and time', 'Action', 'Details', 'By'],
      history.map((h) => [showTime(h.at), h.type, h.text, h.byName]),
    ),
  );

  const blob = await zip.generateAsync({ type: 'blob' }),
    a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Shoe-backup-${today()}.zip`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
