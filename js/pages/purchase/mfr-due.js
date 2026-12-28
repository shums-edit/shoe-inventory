// Balance due tab: manufacturers your sir still has to pay, biggest first, with their unpaid bills.

import { C } from '../../core/database.js';
import { $$, esc, rs } from '../../core/helpers.js';
import { S } from '../../core/state.js';
import { onSnapshot } from '../../../firebase/firebase.js';
import { friendly, toast } from '../../components/messages.js';
import { mfrGroups } from '../../data/mfr-pay.js';
import { moneyTable, wireRows } from '../../components/money-table.js';
import { mfrBillDlg } from '../ledger/mfr-bill.js';
import { mfrPayDlg } from './mfr-payment.js';

export function mfrDueList(box) {
  box.innerHTML = '<div class="empty">Loading…</div>';
  S.viewSubs.push(
    onSnapshot(
      C('purchases'),
      (s) => {
        const groups = mfrGroups(s.docs.map((d) => ({ id: d.id, ...d.data() })))
          .filter((g) => g.due > 0)
          .sort((a, b) => b.due - a.due);
        if (!groups.length) {
          box.innerHTML =
            '<div class="empty"><h2>No balance due</h2><p>Every manufacturer is fully paid.</p></div>';
          return;
        }
        const total = groups.reduce((a, g) => a + g.due, 0);
        box.innerHTML =
          `<div class="sum" style="margin-bottom:14px"><span>Total due to all manufacturers</span><b class="right num big">${rs(Math.round(total * 100) / 100)}</b></div>` +
          groups
            .map((g, gi) => {
              const bills = g.bills.filter((b) => b.due > 0);
              return `<section class="panel" style="margin-bottom:16px" data-g="${gi}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px"><h2>${esc(g.label)}</h2><b class="num">${rs(g.due)} to pay</b></div>
              ${moneyTable(bills.map((b) => ({ date: b.date, billNo: b.billNo, note: b.billNo ? '' : esc(b.purchases.map((p) => p.code || p.brand || p.colour).join(', ')), amount: b.amount, paid: b.paid, due: b.due })))}
              <button class="btn go" data-pay="${gi}" style="margin-top:10px">Add payment</button></section>`;
            })
            .join('');
        $$('[data-g]', box).forEach((sec) => {
          const g = groups[+sec.dataset.g],
            bills = g.bills.filter((b) => b.due > 0);
          wireRows(sec, (i) => mfrBillDlg(g, bills[i]));
        });
        $$('[data-pay]', box).forEach((b) => (b.onclick = () => mfrPayDlg(groups[+b.dataset.pay])));
      },
      (e) => toast(friendly(e), true),
    ),
  );
}
