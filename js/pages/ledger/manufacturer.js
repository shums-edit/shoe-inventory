// One manufacturer in the Ledger: totals, purchases, and sales with paid and due split by share.

import { openDlg } from '../../components/dialog.js';
import { esc, nf, pairs, rs, showDate, sizeText } from '../../core/helpers.js';

export function manufacturerDlg(g) {
  const row = (a, b) => `<span>${a}</span><b class="right num">${b}</b>`;
  openDlg(
    `<h2>${esc(g.label)}</h2>
    <div class="sum" style="margin:10px 0 16px">${row('Invested', rs(g.invested))}${row('Pairs bought', nf.format(g.pairsBought))}${row('Sold (before discount)', rs(g.billed))}${row('Discount on its codes', rs(g.discount))}${row('Pairs sold', nf.format(g.pairsSold))}${row('Received from clients', rs(g.paid))}${row('Still due from clients', rs(g.due))}${row('Pairs in stock', nf.format(g.stock))}</div>
    <p class="small muted" style="margin-bottom:12px">Payments on a bill are split between its manufacturers by their share of the bill. "All items" discounts are only in the overall totals.</p>
    <h3 class="lh">Sales</h3>${
      g.sales.length
        ? `<div class="list-rows">${g.sales
            .map(
              (
                s,
              ) => `<div class="li"><b>${esc(s.bill.billNo)} · ${esc(s.bill.client.name)}</b><span class="side num">${rs(s.billed)}</span>
          <span class="small muted">${showDate(s.bill.date)} · ${esc(s.codes.join(', ') || 'no code')} · ${pairs(s.pairs)}</span><span class="small right num">${s.discount ? `Discount ${rs(s.discount)}` : ''}</span>
          <span class="small full num">Paid ${rs(s.paid)} · ${s.due ? `<span class="bad">Due ${rs(s.due)}</span>` : '<span class="good">Paid in full</span>'}</span></div>`,
            )
            .join('')}</div>`
        : '<p class="muted">No sales yet.</p>'
    }
    <h3 class="lh">Purchases</h3>${
      g.purchases.length
        ? `<div class="list-rows">${g.purchases
            .map(
              (
                p,
              ) => `<div class="li"><b>${esc(p.code || p.brand || '-')} · ${esc(p.colour)}${p.category ? ' · ' + esc(p.category) : ''}</b><span class="side num">${rs(p.amount)}</span>
          <span class="small muted">${showDate(p.date)} · ${esc(sizeText(p.sizes))}</span><span class="small right num">${pairs(p.qty)} at ${rs(p.price)}${p.sellPrice ? `<br>Sell ${rs(p.sellPrice)}` : ''}</span></div>`,
            )
            .join('')}</div>`
        : '<p class="muted">No purchases.</p>'
    }`,
  );
}
