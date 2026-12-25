// Clean all data (owner only): deletes the chosen kinds of records for good. Logins, settings,
// sizes and the delete password are never touched.

import { getDocs, limit, query } from '../../firebase/firebase.js';
import { C, D, log, tx } from '../core/database.js';

export const CLEAN_GROUPS = [
  {
    id: 'stock',
    label: 'Stock and purchases',
    note: 'Inventory, purchase records, brand, colour and manufacturer lists',
    cols: ['items', 'purchases', 'brands', 'colours', 'manufacturers'],
  },
  {
    id: 'sales',
    label: 'Sales',
    note: 'All bills, payments and dues. Bill numbers start again from 1.',
    cols: ['sales', 'counters'],
  },
  { id: 'clients', label: 'Clients', note: 'Saved client names, phones and addresses', cols: ['clients'] },
  { id: 'bin', label: 'Recycle bin', note: 'Everything waiting in the recycle bin', cols: ['bin'] },
  { id: 'history', label: 'History', note: 'All history records', cols: ['history'] },
];

export async function cleanData(groupIds, progress) {
  const groups = CLEAN_GROUPS.filter((g) => groupIds.includes(g.id));
  let done = 0;
  for (const g of groups)
    for (const col of g.cols)
      for (;;) {
        const s = await getDocs(query(C(col), limit(400)));
        if (s.empty) break;
        await tx(async (t) => s.docs.forEach((d) => t.delete(D(col, d.id))));
        done += s.size;
        progress?.(done);
      }
  await tx(async (t) =>
    log(
      t,
      'Clean',
      `Cleaned all data: ${groups.map((g) => g.label).join(', ')} (${done} records deleted for good).`,
    ),
  );
  return done;
}
