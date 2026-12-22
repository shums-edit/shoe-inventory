// Edit an old purchase (admin only).

import { $, clean, esc, plain, r2, shoe, sortSizes, today, total } from '../../core/helpers.js';
import { S } from '../../core/state.js';
import { openDlg } from '../../components/dialog.js';
import { addSizeDlg, readSizes, sizeInputs } from '../../components/size-boxes.js';
import { busy, toast } from '../../components/messages.js';
import { editPurchase } from '../../data/purchase-actions.js';

export function editPurchaseDlg(p) {
  let sizes = sortSizes(new Set([...S.settings.sizes, ...Object.keys(p.sizes)])),
    vals = { ...p.sizes };
  openDlg(
    `<h2>Edit purchase</h2><p class="muted">${esc(shoe(p))}. For a wrong brand or colour, delete this purchase and add it again.</p><form novalidate><div class="grid" style="margin:14px 0"><label class="f"><span>Price per pair (₹)</span><input name="price" data-money inputmode="decimal" value="${p.price}"></label>
    <label class="f"><span>Purchase date</span><input name="date" type="date" max="${today()}" value="${p.date}"></label><label class="f"><span>Note</span><input name="note" maxlength="100" value="${esc(p.note)}"></label></div>
    <div class="row" style="margin-bottom:6px"><b>Pairs in each size</b><button type="button" class="btn sm" data-more>+ Add size</button></div><div class="ladder"></div><div class="err" role="alert"></div><div class="actions"><button class="btn go">Save changes</button></div></form>`,
    (d) => {
      const f = $('form', d),
        l = $('.ladder', d),
        draw = () => (l.innerHTML = sizeInputs(sizes, vals));
      draw();
      $('[data-more]', d).onclick = () =>
        addSizeDlg(sizes, (s) => {
          vals = readSizes(l);
          sizes = sortSizes([...sizes, s]);
          draw();
        });
      f.onsubmit = (e) => {
        e.preventDefault();
        const z = readSizes(l),
          price = r2(+f.price.value || 0),
          err = $('.err', d);
        err.textContent = !(price > 0)
          ? 'Enter the price per pair.'
          : !f.date.value || f.date.value > today()
            ? 'Enter a valid date.'
            : !total(z)
              ? 'Enter at least one pair, or delete the purchase instead.'
              : !plain(f.note.value)
                ? 'Use English letters in the note.'
                : '';
        if (err.textContent) return;
        busy($('.go', f), async () => {
          await editPurchase(p.id, { sizes: z, price, date: f.date.value, note: clean(f.note.value) });
          d.close();
          toast('Purchase updated');
        });
      };
    },
  );
}
