// One manufacturer's bill: the shoes in it, the payments made on it, paid and due.

import { openDlg } from '../../components/dialog.js';
import { isAdmin } from '../../core/state.js';
import { deleteMfrPaymentDlg } from '../purchase/delete-mfr-payment.js';
import { $$, dateTime, esc, pairs, rs, sizeText } from '../../core/helpers.js';

export function mfrBillDlg(g, b) {
  const row = (a, v) => `<span>${a}</span><b class="right num">${v}</b>`;
  openDlg(
    `<h2>${b.billNo ? 'Bill ' + esc(b.billNo) : 'Purchase without bill no.'}</h2><p class="muted">${esc(g.label)} · ${dateTime(b.date, b.at)}</p>
    <div class="sum" style="margin:10px 0 16px">${row('Bill amount', rs(b.amount))}${row('Paid', rs(b.paid))}${row('Due', rs(b.due))}</div>
    <h3 class="lh">Shoes in this bill</h3>
    <div class="table-wrap"><table class="bill-table ledger-table"><thead><tr><th>Shoe</th><th class="right">Pairs</th><th class="right">Price</th><th class="right">Amount</th></tr></thead><tbody>${b.purchases
      .map(
        (p) =>
          `<tr><td>${esc([p.brand, p.code, p.colour, p.category].filter(Boolean).join(' · '))}<span class="small muted" style="display:block">${esc(sizeText(p.sizes))} · ${dateTime(p.date, p.createdAt)}</span></td><td class="right num">${pairs(p.qty)}</td><td class="right num">${rs(p.price)}</td><td class="right num">${rs(p.amount)}</td></tr>`,
      )
      .join('')}</tbody></table></div>
    <h3 class="lh" style="margin-top:16px">Payments</h3>${
      b.payments.length
        ? `<div class="table-wrap"><table class="bill-table ledger-table"><thead><tr><th>Date</th><th>Paid by</th><th class="right">Amount</th>${isAdmin() ? '<th></th>' : ''}</tr></thead><tbody>${b.payments
            .map(
              (x) =>
                `<tr><td>${dateTime(x.date, x.at)}</td><td>${esc(x.mode)}${x.byName ? `<span class="small muted" style="display:block">by ${esc(x.byName)}</span>` : ''}</td><td class="right num">${rs(x.amount)}</td>${isAdmin() ? `<td class="right">${x.pid ? `<button class="btn sm danger" data-dpay="${esc(x.pid)}">Delete</button>` : ''}</td>` : ''}</tr>`,
            )
            .join('')}</tbody></table></div>`
        : `<p class="muted">${b.paid ? 'Counted as paid (entered before payments were recorded).' : 'Nothing paid yet.'}</p>`
    }`,
    (d) => $$('[data-dpay]', d).forEach((b) => (b.onclick = () => deleteMfrPaymentDlg(b.dataset.dpay, b))),
  );
}
