// The rows of a bill table, one row per size: used by both the bill PDF and the billing screen.

import { esc, r2, rs } from '../core/helpers.js';
import { orderSizes } from '../core/state.js';

export const itemsText = (l) => [l.brand, l.colour, l.category].filter(Boolean).join(', ');

export function billRows(lines) {
  const rows = [];
  lines.forEach((l, i) => {
    const left = {};
    for (const s in l.sizes) left[s] = l.sizes[s] - (l.ret?.[s] || 0);
    const sizes = orderSizes(l.category, Object.keys(left)).filter((s) => left[s] > 0);
    if (!sizes.length) {
      rows.push({
        line: i,
        first: true,
        n: i + 1,
        items: itemsText(l) + ' (all returned)',
        code: l.code || '',
        size: '-',
        pairs: 0,
        rate: l.rate,
        amount: 0,
      });
      return;
    }
    sizes.forEach((s, k) =>
      rows.push({
        line: i,
        first: k === 0,
        n: k === 0 ? i + 1 : '',
        items: k === 0 ? itemsText(l) : '',
        code: k === 0 ? l.code || '' : '',
        size: s,
        pairs: left[s],
        rate: l.rate,
        amount: r2(left[s] * l.rate),
        discount: r2(left[s] * (+l.dpp || 0)),
        net: r2(left[s] * (l.rate - (+l.dpp || 0))),
      }),
    );
  });
  return rows;
}

// The bill table as HTML, same columns as the PDF.
export const billTableHtml = (lines) =>
  `<div class="table-wrap"><table class="bill-table"><thead><tr><th>#</th><th>Items</th><th>Code</th><th>Size</th><th class="right">Pairs</th><th class="right">Rate</th><th class="right">Amount</th><th class="right">Discount</th><th class="right">Net amount</th></tr></thead><tbody>${billRows(
    lines,
  )
    .map(
      (r) =>
        `${r.first && r.line > 0 ? '<tr class="gap"><td colspan="9"></td></tr>' : ''}<tr><td>${r.n}</td><td>${esc(r.items)}</td><td>${esc(r.code)}</td><td>${esc(r.size)}</td><td class="right num">${r.pairs}</td><td class="right num">${rs(r.rate)}</td><td class="right num">${rs(r.amount)}</td><td class="right num">${r.discount ? rs(r.discount) : '-'}</td><td class="right num"><b>${rs(r.net)}</b></td></tr>`,
    )
    .join('')}</tbody></table></div>`;
