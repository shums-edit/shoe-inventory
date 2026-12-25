// Saving and editing purchases, with the stock change. Deleting is in bin-actions.js (recycle bin).

import { itemId, key, pairs, r2, rs, shoe, showDate, sizeText, stop, total } from '../core/helpers.js';
import { D, log, stamp, tx } from '../core/database.js';

export async function savePurchase(ref, p) {
  const id = itemId(p.category, p.brand, p.code, p.colour),
    qty = total(p.sizes);
  await tx(async (t) => {
    const iRef = D('items', id),
      bRef = key(p.brand) ? D('brands', key(p.brand)) : null,
      cRef = D('colours', key(p.colour));
    const [done, it, br, co] = await Promise.all([
      t.get(ref),
      t.get(iRef),
      bRef ? t.get(bRef) : null,
      t.get(cRef),
    ]);
    if (done.exists()) return; // a retry after a slow connection never adds stock twice
    if (p.newBrand && br?.exists()) stop(`${br.data().name} already exists. Pick it from the list.`);
    const brand = br?.exists() ? br.data().name : p.brand,
      colour = co.exists() ? co.data().name : p.colour;
    if (bRef && !br.exists()) t.set(bRef, { name: brand, ...stamp() });
    if (!co.exists()) t.set(cRef, { name: colour, ...stamp() });
    if (it.exists()) {
      const d = it.data(),
        sizes = { ...d.sizes };
      for (const s in p.sizes) sizes[s] = (sizes[s] || 0) + p.sizes[s];
      t.update(iRef, { sizes, total: d.total + qty, purchased: d.purchased + qty, lastCost: p.price });
    } else
      t.set(iRef, {
        category: p.category,
        brand,
        brandKey: key(brand),
        code: p.code,
        colour,
        colourKey: key(colour),
        sizes: p.sizes,
        total: qty,
        purchased: qty,
        sold: 0,
        lastCost: p.price,
        lastRate: 0,
      });
    t.set(ref, {
      itemId: id,
      category: p.category,
      brand,
      code: p.code,
      colour,
      sizes: p.sizes,
      qty,
      price: p.price,
      amount: r2(qty * p.price),
      date: p.date,
      note: p.note,
      ...stamp(),
    });
    log(
      t,
      'Purchase',
      `Purchased ${pairs(qty)} of ${shoe({ brand, code: p.code, colour, category: p.category })} at ${rs(p.price)} each. Sizes: ${sizeText(p.sizes)}`,
    );
    if (bRef && !br.exists()) log(t, 'Purchase', `Created new brand ${brand}`);
  });
}

export async function editPurchase(id, n) {
  await tx(async (t) => {
    const ref = D('purchases', id),
      pd = await t.get(ref);
    if (!pd.exists()) stop('This purchase was already deleted.');
    const p = pd.data(),
      iRef = D('items', p.itemId),
      d = (await t.get(iRef)).data();
    const sizes = { ...d.sizes },
      qty = total(n.sizes);
    for (const s of new Set([...Object.keys(p.sizes), ...Object.keys(n.sizes)])) {
      sizes[s] = (sizes[s] || 0) - (p.sizes[s] || 0) + (n.sizes[s] || 0);
      if (sizes[s] < 0)
        stop(
          `Size ${s}: some of these pairs are already sold, so this can't go below ${(p.sizes[s] || 0) - (d.sizes[s] || 0)}.`,
        );
    }
    t.update(iRef, {
      sizes,
      total: d.total - p.qty + qty,
      purchased: d.purchased - p.qty + qty,
      ...(d.lastCost === p.price ? { lastCost: n.price } : {}),
    });
    t.update(ref, {
      sizes: n.sizes,
      qty,
      price: n.price,
      amount: r2(qty * n.price),
      date: n.date,
      note: n.note,
    });
    log(
      t,
      'Edit',
      `Edited purchase of ${shoe(p)}: was ${pairs(p.qty)} at ${rs(p.price)} (${sizeText(p.sizes)}, ${showDate(p.date)}), now ${pairs(qty)} at ${rs(n.price)} (${sizeText(n.sizes)}, ${showDate(n.date)})`,
    );
  });
}
