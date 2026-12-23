// Admin: change the discount and remark on a saved bill, for example after a return.

import { openDlg } from '../../components/dialog.js';
import { busy, toast } from '../../components/messages.js';
import { billMath, balance } from '../../data/bill-actions.js';
import { changeDiscount } from '../../data/discount-actions.js';
import { $, clean, esc, plain, r2, rs } from '../../core/helpers.js';

export function discountDlg(b) {
  const sub = billMath(b.lines, b.gst, 0).sub;
  openDlg(
    `<h2>${b.discount ? 'Change discount' : 'Add discount'}</h2><p class="muted">Bill ${esc(b.billNo)}, ${esc(b.client.name)}. Shoes total: ${rs(sub)}</p>
    <form novalidate><div class="grid" style="margin-top:14px"><label class="f"><span>Discount (₹)</span><input name="a" data-money inputmode="decimal" placeholder="0" value="${b.discount || ''}"></label><label class="f"><span>Remark <i>(optional)</i></span><input name="n" maxlength="80" value="${esc(b.discountNote || '')}"></label></div>
    <div class="sum" style="margin-top:14px"><span>New bill total</span><b class="right num" data-net></b><span>Paid</span><span class="right num">${rs(b.paid)}</span><b data-bl></b><b class="right num" data-bv></b></div>
    <div class="err" role="alert"></div><div class="actions"><button class="btn go">Save discount</button></div></form>`,
    (d) => {
      const f = $('form', d),
        show = () => {
          const n = billMath(b.lines, b.gst, r2(+f.a.value || 0)),
            bal = balance(n.net, b.paid);
          $('[data-net]', d).textContent = rs(n.net);
          $('[data-bl]', d).textContent = bal.refund ? 'To refund to client' : 'Balance due';
          $('[data-bv]', d).textContent = rs(bal.refund || bal.due);
        };
      f.oninput = show;
      show();
      f.a.select();
      f.onsubmit = (e) => {
        e.preventDefault();
        const a = r2(+f.a.value || 0),
          n = clean(f.n.value),
          er = $('.err', d);
        er.textContent =
          a > sub
            ? `Discount can't be more than the shoes total of ${rs(sub)}.`
            : !plain(n)
              ? 'Use English letters in the remark, so the PDF prints correctly.'
              : '';
        if (er.textContent) return;
        busy($('.go', f), async () => {
          await changeDiscount(b.id, a, a ? n : '');
          d.close();
          toast(a ? `Discount saved: ${rs(a)}` : 'Discount removed');
        });
      };
    },
  );
}
