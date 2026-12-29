// One manufacturer in the Ledger: what your sir bought from them, bill by bill, with paid and due.

import { openDlg } from '../../components/dialog.js';
import { esc, rs } from '../../core/helpers.js';
import { moneyTable, wireRows } from '../../components/money-table.js';
import { mfrBillDlg } from './mfr-bill.js';
import { mfrPaymentsHtml, wirePayments } from '../purchase/mfr-payments.js';

export function manufacturerDlg(g, rangeText) {
  const row = (a, b) => `<span>${a}</span><b class="right num">${b}</b>`;
  openDlg(
    `<h2>${esc(g.label)}</h2>${rangeText ? `<p class="small muted">${esc(rangeText)}</p>` : ''}
    <div class="sum" style="margin:10px 0 16px">${row('Total bill amount', rs(g.amount))}${row('Total paid', rs(g.paid))}${row('Total due', rs(g.due))}</div>
    <h3 class="lh">Bought from ${esc(g.name || g.label)}</h3>
    ${moneyTable(
      g.bills.map((b) => ({
        date: b.date,
        at: b.at,
        billNo: b.billNo,
        note: b.billNo ? '' : esc(b.purchases.map((p) => p.code || p.brand || p.colour).join(', ')),
        amount: b.amount,
        paid: b.paid,
        due: b.due,
      })),
    )}${mfrPaymentsHtml(g.payments)}`,
    (d) => {
      wireRows(d, (i) => mfrBillDlg(g, g.bills[i]));
      wirePayments(d, g.payments);
    },
  );
}
