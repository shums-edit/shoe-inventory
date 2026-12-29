// Balance due tab: manufacturers your sir still has to pay, biggest first.
// Each manufacturer is one closed row; tap to open its unpaid bills (numbered 1, 2, 3… oldest first) and Add payment.

import { C } from '../../core/database.js';
import { $$, esc, rs } from '../../core/helpers.js';
import { S } from '../../core/state.js';
import { onSnapshot } from '../../../firebase/firebase.js';
import { friendly, toast } from '../../components/messages.js';
import { mfrGroups } from '../../data/mfr-pay.js';
import { moneyTable, wireRows } from '../../components/money-table.js';
import { mfrBillDlg } from '../ledger/mfr-bill.js';
import { mfrPayDlg } from './mfr-payment.js';
import { wireAccordion } from '../../components/accordion.js';
import { mfrPaymentsHtml, wirePayments } from './mfr-payments.js';

let openKey = '';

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
        if (!groups.some((g) => g.key === openKey)) openKey = '';
        box.innerHTML =
          `<div class="sum" style="margin-bottom:14px"><span>Total due to all manufacturers</span><b class="right num big">${rs(Math.round(total * 100) / 100)}</b></div><div class="acc-list">` +
          groups
            .map((g, gi) => {
              const bills = g.bills.filter((b) => b.due > 0);
              return `<details class="acc" data-key="${esc(g.key)}" data-g="${gi}" ${g.key === openKey ? 'open' : ''}><summary><b>${esc(g.label)}</b><b class="num">${rs(g.due)} to pay</b><span class="small muted full">${bills.length} ${bills.length === 1 ? 'bill' : 'bills'} due</span></summary><div class="acc-body">
              ${moneyTable(bills.map((b) => ({ date: b.date, at: b.at, billNo: b.billNo, note: b.billNo ? '' : esc(b.purchases.map((p) => p.code || p.brand || p.colour).join(', ')), amount: b.amount, paid: b.paid, due: b.due })))}
              ${mfrPaymentsHtml(g.payments)}
              <button class="btn go" data-pay="${gi}" style="margin-top:12px">Add payment</button></div></details>`;
            })
            .join('') +
          '</div>';
        wireAccordion(box, (k) => (openKey = k));
        $$('[data-g]', box).forEach((sec) => {
          const g = groups[+sec.dataset.g],
            bills = g.bills.filter((b) => b.due > 0);
          wireRows(sec, (i) => mfrBillDlg(g, bills[i]));
          wirePayments(sec, g.payments);
        });
        $$('[data-pay]', box).forEach((b) => (b.onclick = () => mfrPayDlg(groups[+b.dataset.pay])));
      },
      (e) => toast(friendly(e), true),
    ),
  );
}
