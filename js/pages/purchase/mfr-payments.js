// The Payments list of one manufacturer: every payment once, with its full amount.
// Tap a payment to see the bills it covered. Admins can delete a wrong payment from here in one go.

import { openDlg } from '../../components/dialog.js';
import { $$, dateTime, esc, r2, rs, showDate } from '../../core/helpers.js';
import { isAdmin } from '../../core/state.js';
import { deleteMfrPaymentDlg } from './delete-mfr-payment.js';

export function mfrPaymentsHtml(payments) {
  if (!payments.length) return '<h3 class="lh" style="margin-top:16px">Payments made</h3><p class="muted small">No payments yet.</p>';
  const sum = r2(payments.reduce((a, x) => a + x.amount, 0));
  return `<h3 class="lh" style="margin-top:16px">Payments made</h3><div class="table-wrap"><table class="bill-table ledger-table money-table pay-table"><thead><tr><th class="sn">#</th><th>Date and time</th><th class="right">Amount</th><th>Paid by</th>${isAdmin() ? '<th></th>' : ''}</tr></thead><tbody>${payments
    .map(
      (x, i) =>
        `<tr class="tap" data-prow="${i}" tabindex="0"><td class="sn num">${i + 1}</td><td>${dateTime(x.date, x.at)}<span class="small muted" style="display:block">${x.bills.length} ${x.bills.length === 1 ? 'bill' : 'bills'}${x.byName ? ' · by ' + esc(x.byName) : ''}</span></td><td class="right num"><b>${rs(x.amount)}</b></td><td>${esc(x.mode)}</td>${isAdmin() ? `<td class="right">${x.pid ? `<button class="btn sm danger" data-dpay="${esc(x.pid)}">Delete</button>` : ''}</td>` : ''}</tr>`,
    )
    .join(
      '',
    )}</tbody><tfoot><tr><td colspan="2"><b>Total paid</b></td><td class="right num"><b>${rs(sum)}</b></td><td colspan="${isAdmin() ? 2 : 1}"></td></tr></tfoot></table></div><p class="small muted" style="margin-top:6px">Tap a payment to see the bills it covered.${isAdmin() ? ' Delete removes the whole payment from every bill at once.' : ''}</p>`;
}

export function wirePayments(box, payments) {
  $$('[data-prow]', box).forEach((r) => {
    const open = (e) => {
      if (e.target.closest('[data-dpay]')) return;
      coveredDlg(payments[+r.dataset.prow]);
    };
    r.onclick = open;
    r.onkeydown = (e) => e.key === 'Enter' && open(e);
  });
  $$('[data-dpay]', box).forEach((b) => (b.onclick = () => deleteMfrPaymentDlg(b.dataset.dpay, b)));
}

function coveredDlg(x) {
  openDlg(
    `<h2>Payment of ${rs(x.amount)}</h2><p class="muted">${dateTime(x.date, x.at)} · ${esc(x.mode)}${x.byName ? ' · by ' + esc(x.byName) : ''}</p>
    <h3 class="lh" style="margin-top:12px">Bills it covered</h3><div class="table-wrap"><table class="bill-table ledger-table"><thead><tr><th>Bill</th><th class="right">From this payment</th></tr></thead><tbody>${x.bills
      .map(
        ({ bill, amount }) =>
          `<tr><td>${bill.billNo ? '<b>' + esc(bill.billNo) + '</b>' : esc(bill.purchases.map((p) => p.code || p.brand || p.colour).join(', '))}<span class="small muted" style="display:block">${showDate(bill.date)}</span></td><td class="right num">${rs(amount)}</td></tr>`,
      )
      .join('')}</tbody></table></div>`,
  );
}
