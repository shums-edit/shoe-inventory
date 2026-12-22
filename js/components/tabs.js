// The tab buttons at the top of Sale and Admin.

import { $$ } from '../core/helpers.js';
import { go } from '../pages/layout.js';

export function segs(view, list, current) {
  return `<div class="seg">${list.map(([k, n]) => `<button data-seg="${k}" aria-pressed="${k === current}">${n}</button>`).join('')}</div>`;
}

export const wireSegs = (view) =>
  $$('[data-seg]').forEach((b) => (b.onclick = () => go(view, b.dataset.seg)));
