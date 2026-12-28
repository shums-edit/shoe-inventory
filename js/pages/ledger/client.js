// One client in the Ledger: their bills, one row each, with paid and due. Tap a bill for its shoes.

import { openDlg } from '../../components/dialog.js';
import { dateTime, esc, pairs, rs, total } from '../../core/helpers.js';
import { moneyTable, wireRows } from '../../components/money-table.js';
import { groupLabel } from '../../core/manufacturer.js';
import { lineAmount, lineDiscount } from '../../data/bill-actions.js';

export function clientDlg(c, rangeText) {
  const row = (a, b) => `<span>${a}</span><b class="right num">${b}</b>`;
  openDlg(
    `<h2>${esc(c.name)}</h2>${c.phone ? `<p class="muted">${esc(c.phone)}</p>` : ''}${rangeText ? `<p class="small muted">${esc(rangeText)}</p>` : ''}
    <div class="sum" style="margin:10px 0 16px">${row('Bills', c.bills.length)}${row('Total bill amount', rs(c.amount))}${row('Total paid', rs(c.paid))}${row('Total due', rs(c.due))}${c.refund ? row('To refund to client', rs(c.refund)) : ''}</div>
    ${moneyTable(
      c.bills.map((x) => ({
        date: x.date,
        at: x.bill.createdAt,
        billNo: x.billNo,
        note: x.cancelled ? 'Cancelled' : '',
        amount: x.amount,
        paid: x.paid,
        due: x.due,
        dueText: x.refund ? `<span class="pill bad">Refund ${rs(x.refund)}</span>` : '',
      })),
    )}`,
    (d) => wireRows(d, (i) => clientBillDlg(c.bills[i])),
  );
}

function clientBillDlg(x) {
  const b = x.bill,
    row = (a, v) => `<span>${a}</span><b class="right num">${v}</b>`,
    lines = b.lines.filter((l) => l.qty - total(l.ret) > 0);
  openDlg(
    `<h2>Bill ${esc(b.billNo)}</h2><p class="muted">${esc(b.client.name)} · ${dateTime(b.date, b.createdAt)}${x.cancelled ? ' · Cancelled' : ''}</p>
    <div class="sum" style="margin:10px 0 16px">${row('Bill amount', rs(x.amount))}${row('Paid', rs(x.paid))}${row('Due', rs(x.due))}${x.refund ? row('To refund', rs(x.refund)) : ''}</div>
    <h3 class="lh">Shoes in this bill</h3>${
      lines.length
        ? `<div class="table-wrap"><table class="bill-table ledger-table"><thead><tr><th>Shoe</th><th>Manufacturer</th><th class="right">Pairs</th><th class="right">Amount</th></tr></thead><tbody>${lines
            .map(
              (l) =>
                `<tr><td>${esc([l.brand, l.code, l.colour, l.category].filter(Boolean).join(' · '))}</td><td>${esc(groupLabel(l))}</td><td class="right num">${pairs(l.qty - total(l.ret))}</td><td class="right num">${rs(lineAmount(l) - lineDiscount(l))}</td></tr>`,
            )
            .join('')}</tbody></table></div><p class="small muted" style="margin-top:6px">Amounts are after the discount per pair. GST and miscellaneous charges are in the bill amount.</p>`
        : '<p class="muted">All shoes were returned.</p>'
    }
    <h3 class="lh" style="margin-top:16px">Payments</h3>${
      b.payments.length
        ? `<div class="table-wrap"><table class="bill-table ledger-table"><thead><tr><th>Date</th><th>Paid by</th><th class="right">Amount</th></tr></thead><tbody>${b.payments
            .map(
              (p) =>
                `<tr><td>${dateTime(p.date, p.at)}</td><td>${p.amount < 0 ? 'Refund · ' : ''}${esc(p.mode)}</td><td class="right num">${rs(p.amount)}</td></tr>`,
            )
            .join('')}</tbody></table></div>`
        : '<p class="muted">Nothing paid yet.</p>'
    }`,
  );
}
