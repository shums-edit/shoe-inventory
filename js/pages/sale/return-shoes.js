// Return shoes from a bill (admin only).

import { openDlg } from '../../components/dialog.js';
import { $, $$, esc, pairs, shoe, sortSizes, total } from '../../core/helpers.js';
import { readSizes } from '../../components/size-boxes.js';
import { busy, toast } from '../../components/messages.js';
import { putBack } from '../../data/bill-actions.js';

export function returnDlg(b) {
  openDlg(
    `<h2>Return shoes</h2><p class="muted">Enter the pairs that came back. They go into the inventory again.</p><form novalidate>${b.lines
      .map((l, i) => {
        const left = Object.fromEntries(Object.keys(l.sizes).map((s) => [s, l.sizes[s] - (l.ret?.[s] || 0)]));
        return `<div data-line="${i}" style="margin-top:14px"><b>${esc(shoe(l))}</b><div class="ladder" style="margin-top:6px">${sortSizes(
          Object.keys(left),
        )
          .map(
            (s) =>
              `<label class="sz in ${left[s] ? '' : 'out'}"><b>${esc(s)}</b><input data-int data-size="${esc(s)}" data-max="${left[s]}" inputmode="numeric" placeholder="0" aria-label="Returned pairs, size ${esc(s)}" ${left[s] ? '' : 'disabled'}><small>of ${left[s]}</small></label>`,
          )
          .join('')}</div></div>`;
      })
      .join(
        '',
      )}<div class="err" role="alert"></div><div class="actions"><button class="btn go">Save return</button></div></form>`,
    (d) => {
      const f = $('form', d);
      f.onsubmit = (e) => {
        e.preventDefault();
        const er = $('.err', d),
          over = $$('[data-size]', f).find((i) => +i.value > +i.dataset.max),
          z = $$('[data-line]', f).map(readSizes);
        er.textContent = over
          ? `Size ${over.dataset.size}: only ${pairs(+over.dataset.max)} can be returned.`
          : !z.some(total)
            ? 'Enter how many pairs came back.'
            : '';
        if (er.textContent) return;
        busy($('.go', f), async () => {
          await putBack(b.id, z);
          d.close();
          toast('Return saved. Stock is back.');
        });
      };
    },
  );
}
