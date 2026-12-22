// The row of size boxes used in Purchase and Sale.

import { $, $$, esc, sizeKey } from '../core/helpers.js';
import { openDlg } from './dialog.js';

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

export function addSizeDlg(have, done) {
  openDlg(
    `<h2>Add a size</h2><form><label class="f"><span>Size</span><input name="n" maxlength="8" required placeholder="For example 5.5 or 42"></label><div class="err" role="alert"></div><div class="actions"><button class="btn go">Add size</button></div></form>`,
    (d) => {
      const f = $('form', d);
      f.n.focus();
      f.onsubmit = (e) => {
        e.preventDefault();
        const s = sizeKey(f.n.value);
        const er = $('.err', d);
        if (!/^[A-Z0-9][A-Z0-9 .\/-]*$/.test(s)) return (er.textContent = 'Use letters and numbers only.');
        if (have.includes(s)) return (er.textContent = 'This size is already shown.');
        d.close();
        done(s);
      };
    },
  );
}
