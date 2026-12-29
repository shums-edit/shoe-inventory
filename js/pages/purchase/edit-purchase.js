// Edit one article of a purchase (admin only).

import { $, clean, esc, plain, r2, rs, shoe, today, total } from '../../core/helpers.js';
import { catSizes, orderSizes } from '../../core/state.js';
import { openDlg } from '../../components/dialog.js';
import { readSizes, sizeInputs } from '../../components/size-boxes.js';
import { busy, toast } from '../../components/messages.js';
import { editPurchase } from '../../data/purchase-actions.js';

export function editPurchaseDlg(p) {
  const sizes = orderSizes(p.category, [...catSizes(p.category), ...Object.keys(p.sizes)]),
    vals = { ...p.sizes };
  openDlg(
    `<h2>Edit purchase</h2><p class="muted">${esc(shoe(p))}. For a wrong brand or colour, delete this purchase and add it again.</p><form novalidate><div class="grid" style="margin:14px 0"><label class="f"><span>Price per pair (₹)</span><input name="price" data-money inputmode="decimal" value="${p.price}"></label><label class="f"><span>Selling price per pair (₹) <i>(optional)</i></span><input name="sell" data-money inputmode="decimal" value="${p.sellPrice || ''}"></label>
    <label class="f"><span>Purchase date</span><input name="date" type="date" max="${today()}" value="${p.date}"></label><label class="f"><span>Note</span><input name="note" maxlength="100" value="${esc(p.note)}"></label><label class="f"><span>Manufacturer's bill no. <i>(optional)</i></span><input name="billNo" maxlength="30" autocomplete="off" value="${esc(p.billNo || '')}"></label></div>${p.entry ? '<p class="small muted" style="margin-bottom:10px">Bill no., purchase date and note are shared by every article of this purchase. Changing them here changes them for all.</p>' : ''}${p.paid && typeof p.due === 'number' ? `<p class="small muted" style="margin-bottom:10px">Already paid on this purchase: ${rs(p.paid)}. The amount can't go below it.</p>` : ''}
    <div class="row" style="margin-bottom:6px"><b>Pairs in each size</b></div><div class="ladder"></div><div class="err" role="alert"></div><div class="actions"><button class="btn go">Save changes</button></div></form>`,
    (d) => {
      const f = $('form', d),
        l = $('.ladder', d),
        draw = () => (l.innerHTML = sizeInputs(sizes, vals));
      draw();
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
              : !plain(f.note.value + f.billNo.value)
                ? 'Use English letters in the note and bill no.'
                : typeof p.due === 'number' && r2(total(z) * price) < p.paid
                  ? `${rs(p.paid)} is already paid on this purchase, so the amount (${rs(r2(total(z) * price))}) can't go below that.`
                : '';
        if (err.textContent) return;
        busy($('.go', f), async () => {
          await editPurchase(p.id, {
            sizes: z,
            price,
            sellPrice: r2(+f.sell.value || 0),
            date: f.date.value,
            note: clean(f.note.value),
            billNo: clean(f.billNo.value),
          }, p.entry);
          d.close();
          toast('Purchase updated');
        });
      };
    },
  );
}
