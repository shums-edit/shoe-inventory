// Admin: change the discount per pair on each item of a saved bill, for example after a return.

import { openDlg } from '../../components/dialog.js';
import { busy, toast } from '../../components/messages.js';
import { balance, billTotals } from '../../data/bill-actions.js';
import { changeDiscount } from '../../data/discount-actions.js';
import { itemsText } from '../../data/bill-rows.js';
import { $, $$, esc, r2, rs, total } from '../../core/helpers.js';

export function discountDlg(b) {
  openDlg(
    `<h2>Change discount</h2><p class="muted">Bill ${esc(b.billNo)}, ${esc(b.client.name)}. Enter the discount per pair for each item.</p>
    <form novalidate><div class="dpp-list">${b.lines
      .map(
        (
          l,
          i,
        ) => `<label class="dpp-row"><span><b>${esc(l.code || '-')}</b> · ${esc(itemsText(l))}<span class="small muted" style="display:block">${l.qty - total(l.ret)} pairs at ${rs(l.rate)}</span></span>
        <span class="f"><span>Discount per pair (₹)</span><input data-dpp="${i}" data-money inputmode="decimal" placeholder="0" value="${l.dpp || ''}"></span></label>`,
      )
      .join('')}</div>
    <div class="sum" style="margin-top:14px"><span>Discount</span><b class="right num" data-disc></b><span>New bill total</span><b class="right num" data-net></b><span>Paid</span><span class="right num">${rs(b.paid)}</span><b data-bl></b><b class="right num" data-bv></b></div>
    <div class="err" role="alert"></div><div class="actions"><button class="btn go">Save discount</button></div></form>`,
    (d) => {
      const f = $('form', d),
        read = () => $$('[data-dpp]', d).map((i) => r2(+i.value || 0)),
        show = () => {
          const lines = b.lines.map((l, i) => ({ ...l, dpp: read()[i] })),
            n = billTotals(b, lines),
            bal = balance(n.net, b.paid);
          $('[data-disc]', d).textContent = rs(n.disc);
          $('[data-net]', d).textContent = rs(n.net);
          $('[data-bl]', d).textContent = bal.refund ? 'To refund to client' : 'Balance due';
          $('[data-bv]', d).textContent = rs(bal.refund || bal.due);
          $('.err', d).textContent = '';
        };
      f.oninput = show;
      show();
      f.onsubmit = (e) => {
        e.preventDefault();
        const dpps = read(),
          er = $('.err', d),
          bad = b.lines.findIndex((l, i) => dpps[i] > l.rate);
        er.textContent =
          bad >= 0
            ? `Item ${bad + 1}: discount per pair can't be more than its rate of ${rs(b.lines[bad].rate)}.`
            : '';
        if (er.textContent) return;
        busy($('.go', f), async () => {
          await changeDiscount(b.id, dpps);
          d.close();
          toast('Discount saved');
        });
      };
    },
  );
}
