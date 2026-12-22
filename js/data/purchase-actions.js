// Saving, editing and deleting purchases, with the stock change.

import { itemId, key, pairs, r2, rs, shoe, showDate, sizeText, stop, total } from '../core/helpers.js';
import { D, log, stamp, tx } from '../core/database.js';
import { S } from '../core/state.js';

export async function savePurchase(ref, p) {
  const id = itemId(p.brand, p.code, p.colour),
    qty = total(p.sizes);
  await tx(async (t) => {
    const iRef = D('items', id),
      bRef = D('brands', key(p.brand)),
      cRef = D('colours', key(p.colour));
    const [done, it, br, co] = await Promise.all([t.get(ref), t.get(iRef), t.get(bRef), t.get(cRef)]);
    if (done.exists()) return; // a retry after a slow connection never adds stock twice
    if (p.newBrand && br.exists()) stop(`${br.data().name} already exists. Pick it from the list.`);
    const brand = br.exists() ? br.data().name : p.brand,
      colour = co.exists() ? co.data().name : p.colour;
    if (!br.exists()) t.set(bRef, { name: brand, ...stamp() });
    if (!co.exists()) t.set(cRef, { name: colour, ...stamp() });
    if (it.exists()) {
      const d = it.data(),
        sizes = { ...d.sizes };
      for (const s in p.sizes) sizes[s] = (sizes[s] || 0) + p.sizes[s];
      t.update(iRef, { sizes, total: d.total + qty, purchased: d.purchased + qty, lastCost: p.price });
    } else
      t.set(iRef, {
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
      `Purchased ${pairs(qty)} of ${shoe({ brand, code: p.code, colour })} at ${rs(p.price)} each. Sizes: ${sizeText(p.sizes)}`,
    );
    if (!br.exists()) log(t, 'Purchase', `Created new brand ${brand}`);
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

export async function deletePurchase(id) {
  await tx(async (t) => {
    const ref = D('purchases', id),
      pd = await t.get(ref);
    if (!pd.exists()) return;
    const p = pd.data(),
      iRef = D('items', p.itemId),
      d = (await t.get(iRef)).data(),
      sizes = { ...d.sizes };
    for (const s in p.sizes) {
      sizes[s] = (sizes[s] || 0) - p.sizes[s];
      if (sizes[s] < 0) stop(`Can't delete: some size ${s} pairs from this purchase are already sold.`);
    }
    const purchased = d.purchased - p.qty;
    if (purchased === 0) {
      // nothing left of this shoe: clear it, and its brand if unused (fixes spelling mistakes)
      t.delete(iRef);
      const others = S.items.filter((i) => i.id !== p.itemId);
      if (!others.some((i) => i.brandKey === d.brandKey)) t.delete(D('brands', d.brandKey));
      if (!others.some((i) => i.colourKey === d.colourKey)) t.delete(D('colours', d.colourKey));
    } else t.update(iRef, { sizes, purchased, total: d.total - p.qty });
    t.delete(ref);
    log(
      t,
      'Delete',
      `Deleted purchase of ${pairs(p.qty)} of ${shoe(p)} at ${rs(p.price)}, dated ${showDate(p.date)}`,
    );
  });
}
