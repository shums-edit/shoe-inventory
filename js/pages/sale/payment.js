// Add payment and record refund.

import { openDlg } from '../../components/dialog.js';
import { $, esc, r2, rs, today } from '../../core/helpers.js';
import { busy, toast } from '../../components/messages.js';
import { addPayment } from '../../data/bill-actions.js';

export function payDlg(b, refund) {
  const max = refund ? b.refund : b.due;
  openDlg(
    `<h2>${refund ? 'Record refund' : 'Add payment'}</h2><p class="muted">Bill ${esc(b.billNo)}, ${esc(b.client.name)}. ${refund ? 'To refund' : 'Due'}: ${rs(max)}</p><form novalidate><div class="grid" style="margin-top:14px"><label class="f"><span>Amount (₹)</span><input name="a" data-money inputmode="decimal" value="${max}"></label><label class="f"><span>Paid by</span><select name="m"><option>Cash</option><option>UPI</option><option>Bank</option><option>Cheque</option></select></label><label class="f"><span>Date</span><input type="date" name="d" value="${today()}" max="${today()}"></label></div><div class="err" role="alert"></div><div class="actions"><button class="btn go">Save ${refund ? 'refund' : 'payment'}</button></div></form>`,
    (d) => {
      const f = $('form', d);
      f.a.select();
      f.onsubmit = (e) => {
        e.preventDefault();
        const a = r2(+f.a.value || 0),
          er = $('.err', d);
        er.textContent = !(a > 0)
          ? 'Enter the amount.'
          : a > max
            ? `The amount can't be more than ${rs(max)}.`
            : !f.d.value || f.d.value > today()
              ? 'Enter a valid date.'
              : '';
        if (er.textContent) return;
        busy($('.go', f), async () => {
          await addPayment(b.id, a, f.m.value, f.d.value, refund);
          d.close();
          toast(refund ? 'Refund saved' : 'Payment saved');
        });
      };
    },
  );
}
