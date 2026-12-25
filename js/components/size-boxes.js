// The row of size boxes used in Purchase and Sale.

import { $$, esc } from '../core/helpers.js';

export function sizeInputs(sizes, vals, stock) {
  return sizes
    .map(
      (s) =>
        `<label class="sz in"><b>${esc(s)}</b><input data-int data-size="${esc(s)}" inputmode="numeric" autocomplete="off" aria-label="Pairs in size ${esc(s)}" value="${vals[s] || ''}" placeholder="0">${stock ? `<small data-left="${esc(s)}"></small>` : ''}</label>`,
    )
    .join('');
}

export const readSizes = (r) =>
  Object.fromEntries(
    $$('[data-size]', r)
      .map((i) => [i.dataset.size, +i.value || 0])
      .filter((x) => x[1] > 0),
  );
