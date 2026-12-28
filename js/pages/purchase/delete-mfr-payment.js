// Admins only: delete a payment to a manufacturer typed by mistake, after showing what will be undone.

import { confirmDlg } from '../../components/dialog.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { $, $$, dateTime, esc, r2, rs, showDate } from '../../core/helpers.js';
import { groupLabel } from '../../core/manufacturer.js';
import { deleteMfrPayment, paymentParts } from '../../data/mfr-pay.js';

const billText = (p) =>
  p.billNo ? `Bill ${esc(p.billNo)}` : `${esc([p.code || p.brand, p.colour].filter(Boolean).join(' · '))} (${showDate(p.date)})`;

export async function deleteMfrPaymentDlg(pid, btn) {
  let parts;
  try {
    parts = await paymentParts(pid);
  } catch (e) {
    return toast(friendly(e), true);
  }
  if (!parts.length) return toast('This payment was already deleted.', true);
  const first = parts[0].p.payments.find((x) => x.pid === pid),
    total = r2(parts.reduce((a, x) => a + x.amount, 0)),
    // Items of the same bill are listed once.
    bills = new Map();
  parts.forEach(({ p, amount }) => {
    const k = p.billNo ? 'b:' + p.billNo : 'p:' + p.id;
    bills.set(k, { text: billText(p), amount: r2((bills.get(k)?.amount || 0) + amount) });
  });
  if (
    !(await confirmDlg(
      'Delete this payment?',
      `${rs(total)} paid to ${esc(groupLabel(parts[0].p))} on ${dateTime(first.date, first.at)} (${esc(first.mode)}) will be deleted.<br><br>These will be due again:<br>${[
        ...bills.values(),
      ]
        .map((b) => `• ${b.text}: ${rs(b.amount)}`)
        .join('<br>')}<br><br>After deleting, add the correct payment again with Add payment.`,
      'Delete payment',
      true,
    ))
  )
    return;
  busy(btn, async () => {
    await deleteMfrPayment(pid);
    toast(`Payment of ${rs(total)} deleted`);
    // Close the bill windows and redraw the Ledger, so nothing old stays on screen.
    $$('dialog[open]').forEach((d) => d.close());
    $('#lRefresh')?.click();
  });
}
