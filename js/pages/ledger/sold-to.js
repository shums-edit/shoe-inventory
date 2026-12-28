// Manufacturer filter in Clients: one client's purchases of that manufacturer's shoes, date by date.

import { openDlg } from '../../components/dialog.js';
import { esc, pairs, r2, rs, showDate } from '../../core/helpers.js';

export function soldToDlg(c, label, rangeText) {
  openDlg(
    `<h2>${esc(c.name)}</h2><p class="muted">${esc(label)} shoes sold to ${esc(c.name)}</p>${rangeText ? `<p class="small muted">${esc(rangeText)}</p>` : ''}
    <div class="sum" style="margin:10px 0 16px"><span>Bills</span><b class="right num">${c.bills}</b><span>Pairs</span><b class="right num">${pairs(c.pairs)}</b><span>Sold amount</span><b class="right num">${rs(c.amount)}</b></div>
    <div class="table-wrap"><table class="bill-table ledger-table money-table"><thead><tr><th class="sn">#</th><th>Date</th><th>Bill no.</th><th>Shoes</th><th class="right">Pairs</th><th class="right">Amount</th></tr></thead><tbody>${c.items
      .map(
        (x, i) =>
          `<tr><td class="sn num">${i + 1}</td><td>${showDate(x.date)}</td><td><b>${esc(x.bill.billNo)}</b></td><td>${esc([x.line.brand, x.line.code, x.line.colour].filter(Boolean).join(' · '))}</td><td class="right num">${x.pairs}</td><td class="right num">${rs(x.amount)}</td></tr>`,
      )
      .join(
        '',
      )}</tbody><tfoot><tr><td colspan="4"><b>Total</b></td><td class="right num"><b>${c.pairs}</b></td><td class="right num"><b>${rs(r2(c.amount))}</b></td></tr></tfoot></table></div>
    <p class="small muted" style="margin-top:6px">Amounts are after the discount per pair. What the client paid is on the client's own page.</p>`,
  );
}
