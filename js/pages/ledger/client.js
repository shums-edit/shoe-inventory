// One client in the Ledger: totals, then bills and payments date by date with how much they still owe.

import { openDlg } from '../../components/dialog.js';
import { esc, rs, showDate } from '../../core/helpers.js';

export function clientDlg(c) {
  const row = (a, b) => `<span>${a}</span><b class="right num">${b}</b>`;
  const line = (e) =>
    e.kind === 'bill'
      ? `<tr><td>${showDate(e.date)}</td><td><span class="pill">${e.cancelled ? 'Cancelled bill' : 'Bill'}</span> ${esc(e.bill.billNo)}${e.discount ? `<span class="small muted" style="display:block">discount ${rs(e.discount)}</span>` : ''}</td><td class="right num">${rs(e.amount)}</td><td></td><td class="right num"><b class="${e.balance < 0 ? 'good' : ''}">${rs(e.balance)}</b></td></tr>`
      : `<tr><td>${showDate(e.date)}</td><td><span class="pill good">${e.amount < 0 ? 'Refund' : 'Payment'}</span> ${esc(e.bill.billNo)} · ${esc(e.mode)}</td><td></td><td class="right num">${rs(e.amount)}</td><td class="right num"><b class="${e.balance < 0 ? 'good' : ''}">${rs(e.balance)}</b></td></tr>`;
  openDlg(
    `<h2>${esc(c.name)}</h2>${c.phone ? `<p class="muted">${esc(c.phone)}</p>` : ''}
    <div class="sum" style="margin:10px 0 16px">${row('Bills', c.bills)}${row('Billed', rs(c.billed))}${row('Discount given', rs(c.discount))}${row('Received', rs(c.received))}${row('Still owes', rs(c.due))}${c.refund ? row('To refund to client', rs(c.refund)) : ''}</div>
    <h3 class="lh">Date by date</h3>
    <div class="table-wrap"><table class="bill-table ledger-table"><thead><tr><th>Date</th><th>Details</th><th class="right">Bill</th><th class="right">Paid</th><th class="right">Owes</th></tr></thead><tbody>${c.entries.map(line).join('')}</tbody></table></div>
    <p class="small muted" style="margin-top:8px">A minus amount in "Owes" means money is to be returned to the client.</p>`,
  );
}
