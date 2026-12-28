// The simple bill-by-bill table used for manufacturers and clients:
// Date | Bill no. | Bill amount | Paid | Due, with the total at the bottom. Tap a row for its details.

import { $$, esc, r2, rs, showDate } from '../core/helpers.js';

// rows: [{ date, billNo, note, amount, paid, due, dueText }]
export function moneyTable(rows, { billHead = 'Bill no.' } = {}) {
  const sum = (k) => r2(rows.reduce((a, x) => a + (x[k] || 0), 0));
  return `<div class="table-wrap"><table class="bill-table ledger-table money-table"><thead><tr><th>Date</th><th>${billHead}</th><th class="right">Bill amount</th><th class="right">Paid</th><th class="right">Due</th></tr></thead><tbody>${rows
    .map(
      (x, i) =>
        `<tr class="tap" data-row="${i}" tabindex="0"><td>${showDate(x.date)}</td><td>${x.billNo ? `<b>${esc(x.billNo)}</b>` : '<span class="muted">No bill no.</span>'}${x.note ? `<span class="small muted" style="display:block">${x.note}</span>` : ''}</td><td class="right num">${rs(x.amount)}</td><td class="right num">${rs(x.paid)}</td><td class="right num">${x.dueText || (x.due ? `<b class="bad-text">${rs(x.due)}</b>` : `<span class="good">${rs(0)}</span>`)}</td></tr>`,
    )
    .join(
      '',
    )}</tbody><tfoot><tr><td colspan="2"><b>Total</b></td><td class="right num"><b>${rs(sum('amount'))}</b></td><td class="right num"><b>${rs(sum('paid'))}</b></td><td class="right num"><b>${rs(sum('due'))}</b></td></tr></tfoot></table></div><p class="small muted" style="margin-top:6px">Tap a bill to see its details and payments.</p>`;
}

export const wireRows = (box, fn) =>
  $$('[data-row]', box).forEach((r) => {
    r.onclick = () => fn(+r.dataset.row);
    r.onkeydown = (e) => e.key === 'Enter' && fn(+r.dataset.row);
  });
