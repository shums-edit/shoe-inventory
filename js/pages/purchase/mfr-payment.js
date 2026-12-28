// Add payment to a manufacturer: one amount, the oldest bills are cleared first.

import { openDlg } from '../../components/dialog.js';
import { $, esc, r2, rs, showDate, today } from '../../core/helpers.js';
import { busy, toast } from '../../components/messages.js';
import { allocate, oldestFirst, payManufacturer } from '../../data/mfr-pay.js';

export function mfrPayDlg(g) {
  const unpaid = g.bills.flatMap((b) => b.purchases).filter((p) => p.due > 0).sort(oldestFirst),
    billOf = (p) => g.bills.find((b) => b.purchases.includes(p));
  openDlg(
    `<h2>Add payment</h2><p class="muted">${esc(g.label)}. Total due: <b class="num">${rs(g.due)}</b></p>
    <form novalidate><div class="grid" style="margin-top:14px"><label class="f"><span>Amount (₹)</span><input name="a" data-money inputmode="decimal" value="${g.due}"></label><label class="f"><span>Paid by</span><select name="m"><option>Cash</option><option>UPI</option><option>Bank</option><option>Cheque</option></select></label><label class="f"><span>Date</span><input type="date" name="d" value="${today()}" max="${today()}"></label></div>
    <p class="small muted" style="margin-top:10px">The oldest bills are cleared first.</p><div data-plan></div>
    <div class="err" role="alert"></div><div class="actions"><button class="btn go">Save payment</button></div></form>`,
    (d) => {
      const f = $('form', d),
        plan = () => {
          const a = r2(+f.a.value || 0),
            byBill = new Map();
          if (!(a > 0) || a > g.due) return ($('[data-plan]', d).innerHTML = '');
          for (const x of allocate(unpaid, a)) {
            const b = billOf(x.p),
              k = b.key;
            if (!byBill.has(k)) byBill.set(k, { b, part: 0 });
            byBill.get(k).part = r2(byBill.get(k).part + x.part);
          }
          $('[data-plan]', d).innerHTML =
            `<div class="table-wrap" style="margin-top:6px"><table class="bill-table ledger-table"><thead><tr><th>Bill</th><th class="right">Due now</th><th class="right">This payment</th><th class="right">Due after</th></tr></thead><tbody>${[
              ...byBill.values(),
            ]
              .map(
                ({ b, part }) =>
                  `<tr><td>${b.billNo ? esc(b.billNo) : 'No bill no.'}<span class="small muted" style="display:block">${showDate(b.date)}</span></td><td class="right num">${rs(b.due)}</td><td class="right num">${rs(part)}</td><td class="right num">${r2(b.due - part) ? rs(r2(b.due - part)) : '<span class="good">Cleared</span>'}</td></tr>`,
              )
              .join(
                '',
              )}</tbody></table></div><p class="small" style="margin-top:6px">Total due after this payment: <b class="num">${rs(r2(g.due - a))}</b></p>`;
        };
      f.a.select();
      f.a.addEventListener('input', () => {
        $('.err', d).textContent = '';
        plan();
      });
      plan();
      f.onsubmit = (e) => {
        e.preventDefault();
        const a = r2(+f.a.value || 0),
          er = $('.err', d);
        er.textContent = !(a > 0)
          ? 'Enter the amount.'
          : a > g.due
            ? `The amount can't be more than ${rs(g.due)}, the total due.`
            : !f.d.value || f.d.value > today()
              ? 'Enter a valid date.'
              : '';
        if (er.textContent) return;
        busy($('.go', f), async () => {
          await payManufacturer(g.key, a, f.m.value, f.d.value);
          d.close();
          toast(`Payment of ${rs(a)} saved`);
        });
      };
    },
  );
}
