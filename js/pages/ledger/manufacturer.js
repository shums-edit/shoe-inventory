// One manufacturer in the Ledger: totals, then everything date by date with the due left after each date.

import { openDlg } from '../../components/dialog.js';
import { esc, nf, pairs, rs, showDate, sizeText } from '../../core/helpers.js';

export function manufacturerDlg(g) {
  const row = (a, b) => `<span>${a}</span><b class="right num">${b}</b>`;
  const line = (e) => {
    if (e.kind === 'purchase')
      return `<tr><td>${showDate(e.date)}</td><td><span class="pill">Purchase</span> ${esc(e.p.code || e.p.brand || '-')} · ${esc(e.p.colour)}${e.p.category ? ' · ' + esc(e.p.category) : ''}<span class="small muted" style="display:block">${esc(sizeText(e.p.sizes))} · ${pairs(e.p.qty)} at ${rs(e.p.price)}${e.p.sellPrice ? ` · sell ${rs(e.p.sellPrice)}` : ''}</span></td><td class="right num">${rs(e.invested)}<span class="small muted" style="display:block">invested</span></td><td class="right num muted">${rs(e.balance)}</td></tr>`;
    if (e.kind === 'sale')
      return `<tr><td>${showDate(e.date)}</td><td><span class="pill">Sale</span> ${esc(e.bill.billNo)} · ${esc(e.bill.client.name)}<span class="small muted" style="display:block">${esc(e.codes.join(', ') || 'no code')} · ${pairs(e.pairs)} · ${rs(e.billed)}${e.discount ? ` · discount ${rs(e.discount)}` : ''}</span></td><td class="right num">${rs(e.share)}<span class="small muted" style="display:block">bill share</span></td><td class="right num"><b>${rs(e.balance)}</b></td></tr>`;
    return `<tr><td>${showDate(e.date)}</td><td><span class="pill good">${e.amount < 0 ? 'Refund' : 'Received'}</span> ${esc(e.bill.billNo)} · ${esc(e.mode)}</td><td class="right num good">${rs(e.amount)}<span class="small muted" style="display:block">received</span></td><td class="right num"><b>${rs(e.balance)}</b></td></tr>`;
  };
  openDlg(
    `<h2>${esc(g.label)}</h2>
    <div class="sum" style="margin:10px 0 16px">${row('Invested', rs(g.invested))}${row('Pairs bought', nf.format(g.pairsBought))}${row('Sold (before discount)', rs(g.billed))}${row('Discount on its codes', rs(g.discount))}${row('Pairs sold', nf.format(g.pairsSold))}${row('Received from clients', rs(g.paid))}${row('Still due from clients', rs(g.due))}${row('Pairs in stock', nf.format(g.stock))}</div>
    <p class="small muted" style="margin-bottom:10px">Payments on a bill are split between its manufacturers by their share of the bill. "All items" discounts are only in the overall totals.</p>
    <h3 class="lh">Date by date</h3>${
      g.entries.length
        ? `<div class="table-wrap"><table class="bill-table ledger-table"><thead><tr><th>Date</th><th>Details</th><th class="right">Amount</th><th class="right">Due left</th></tr></thead><tbody>${g.entries.map(line).join('')}</tbody></table></div>`
        : '<p class="muted">Nothing yet.</p>'
    }`,
  );
}
