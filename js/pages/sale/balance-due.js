// Balance due tab: unpaid bills for each client.

import { S } from '../../core/state.js';
import { onSnapshot, query, where } from '../../../firebase/firebase.js';
import { C } from '../../core/database.js';
import { esc, r2, rs } from '../../core/helpers.js';
import { billRow, wireBills } from './sold.js';
import { friendly, toast } from '../../components/messages.js';

export function dueList(box) {
  box.innerHTML = '<div class="empty">Loading…</div>';
  S.viewSubs.push(
    onSnapshot(
      query(C('sales'), where('due', '>', 0)),
      (s) => {
        const g = new Map();
        s.docs.forEach((d) => {
          const b = d.data();
          if (!g.has(b.clientKey)) g.set(b.clientKey, { name: b.client.name, due: 0, docs: [] });
          const x = g.get(b.clientKey);
          x.due = r2(x.due + b.due);
          x.docs.push(d);
        });
        box.innerHTML = g.size
          ? [...g.values()]
              .sort((a, b) => b.due - a.due)
              .map(
                (x) =>
                  `<section style="margin-bottom:16px"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2>${esc(x.name)}</h2><b class="num">${rs(x.due)} due</b></div><div class="list-rows">${x.docs
                    .sort((a, b) => a.data().date.localeCompare(b.data().date))
                    .map((d) => billRow(d.id, d.data()))
                    .join('')}</div></section>`,
              )
              .join('')
          : '<div class="empty"><h2>No balance due</h2><p>Every bill is fully paid.</p></div>';
        wireBills(box);
      },
      (e) => toast(friendly(e), true),
    ),
  );
}
