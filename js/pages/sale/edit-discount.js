// Admin: change the discounts on a saved bill, for example after a return.

import { openDlg } from '../../components/dialog.js';
import { busy, toast } from '../../components/messages.js';
import { billMath, balance, discOf, miscOf } from '../../data/bill-actions.js';
import { changeDiscount } from '../../data/discount-actions.js';
import { discountRows } from '../../components/discount-rows.js';
import { $, esc, rs } from '../../core/helpers.js';

export function discountDlg(b) {
  const sub = billMath(b.lines, b.gst).sub;
  openDlg(
    `<h2>${b.discount ? 'Change discounts' : 'Add discount'}</h2><p class="muted">Bill ${esc(b.billNo)}, ${esc(b.client.name)}. Shoes total: ${rs(sub)}</p>
    <form novalidate><div id="dlgDisc" style="margin-top:12px"></div>
    <div class="sum" style="margin-top:14px"><span>New bill total</span><b class="right num" data-net></b><span>Paid</span><span class="right num">${rs(b.paid)}</span><b data-bl></b><b class="right num" data-bv></b></div>
    <div class="err" role="alert"></div><div class="actions"><button class="btn go">Save discounts</button></div></form>`,
    (d) => {
      const f = $('form', d),
        show = () => {
          const n = billMath(b.lines, b.gst, rows.list(), miscOf(b).amount),
            bal = balance(n.net, b.paid);
          $('[data-net]', d).textContent = rs(n.net);
          $('[data-bl]', d).textContent = bal.refund ? 'To refund to client' : 'Balance due';
          $('[data-bv]', d).textContent = rs(bal.refund || bal.due);
          $('.err', d).textContent = '';
        };
      const rows = discountRows($('#dlgDisc', d), { lines: () => b.lines, start: discOf(b), changed: show });
      show();
      f.onsubmit = (e) => {
        e.preventDefault();
        const er = $('.err', d);
        er.textContent = rows.check();
        if (er.textContent) return;
        const list = rows.list();
        busy($('.go', f), async () => {
          await changeDiscount(b.id, list);
          d.close();
          toast(list.length ? 'Discounts saved' : 'Discount removed');
        });
      };
    },
  );
}
