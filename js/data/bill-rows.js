// The rows of a bill table, one row per size: used by both the bill PDF and the billing screen.

import { r2 } from '../core/helpers.js';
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
      }),
    );
  });
  return rows;
}
