// Saving and editing purchases, with the stock change. Deleting is in bin-actions.js (recycle bin).

import { itemId, key, pairs, r2, rs, shoe, showDate, sizeText, stop, total } from '../core/helpers.js';
import { D, log, stamp, tx } from '../core/database.js';
import { S } from '../core/state.js';

export async function savePurchase(ref, p) {
  const id = itemId(p.category, p.brand, p.code, p.colour),
    qty = total(p.sizes);
  await tx(async (t) => {
    const iRef = D('items', id),
      bRef = key(p.brand) ? D('brands', key(p.brand)) : null,
      cRef = D('colours', key(p.colour)),
      mRef = p.mfrCode ? D('manufacturers', key(p.mfrCode)) : null;
    const [done, it, br, co, mf] = await Promise.all([
      t.get(ref),
      t.get(iRef),
      bRef ? t.get(bRef) : null,
      t.get(cRef),
      mRef ? t.get(mRef) : null,
    ]);
    if (done.exists()) return; // a retry after a slow connection never adds stock twice
    if (p.newBrand && br?.exists()) stop(`${br.data().name} already exists. Pick it from the list.`);
    const brand = br?.exists() ? br.data().name : p.brand,
      colour = co.exists() ? co.data().name : p.colour;
    if (bRef && !br.exists()) t.set(bRef, { name: brand, ...stamp() });
    // One manufacturer code, one manufacturer: a saved name always wins.
    let manufacturer = p.manufacturer || '';
    if (mRef) {
      const saved = mf.exists() ? mf.data().name : null;
      if (saved) manufacturer = saved;
      else if (mf.exists() && manufacturer) t.update(mRef, { name: manufacturer });
      else if (!mf.exists()) t.set(mRef, { code: p.mfrCode, name: manufacturer, ...stamp() });
    }
    const mfrFields = {
      manufacturer,
      mfrCode: p.mfrCode || '',
      ...(p.sellPrice > 0 ? { sellPrice: p.sellPrice } : {}),
    };
    if (!co.exists()) t.set(cRef, { name: colour, ...stamp() });
    if (it.exists()) {
      const d = it.data(),
        sizes = { ...d.sizes };
      for (const s in p.sizes) sizes[s] = (sizes[s] || 0) + p.sizes[s];
      t.update(iRef, {
        sizes,
        total: d.total + qty,
        purchased: d.purchased + qty,
        lastCost: p.price,
        ...mfrFields,
      });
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
        sellPrice: 0,
        ...mfrFields,
      });
    const amount = r2(qty * p.price),
      paidNow = r2(Math.min(p.paidNow || 0, amount));
    t.set(ref, {
      itemId: id,
      category: p.category,
      brand,
      code: p.code,
      colour,
      manufacturer,
      mfrCode: p.mfrCode || '',
      sellPrice: p.sellPrice || 0,
      sizes: p.sizes,
      qty,
      price: p.price,
      amount,
      billNo: p.billNo || '',
      paid: paidNow,
      due: r2(amount - paidNow),
      payments: paidNow
        ? [{ amount: paidNow, mode: p.payMode || 'Cash', date: p.date, at: Date.now(), byName: S.me.name, pid: ref.id }]
        : [],
      date: p.date,
      note: p.note,
      ...stamp(),
    });
    log(
      t,
      'Purchase',
      `Purchased ${pairs(qty)} of ${shoe({ brand, code: p.code, colour, category: p.category })}${manufacturer ? ' from ' + manufacturer : ''} at ${rs(p.price)} each${p.sellPrice ? `, selling price ${rs(p.sellPrice)}` : ''}${p.billNo ? `, bill no. ${p.billNo}` : ''}. Sizes: ${sizeText(p.sizes)}. Amount ${rs(amount)}, ${paidNow ? `paid now ${rs(paidNow)} (${p.payMode || 'Cash'}), due ${rs(r2(amount - paidNow))}` : 'not paid yet'}`,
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
      ...(n.sellPrice !== (p.sellPrice || 0) && n.sellPrice > 0 ? { sellPrice: n.sellPrice } : {}),
    });
    const amount = r2(qty * n.price),
      hasPay = typeof p.due === 'number';
    if (hasPay && amount < p.paid)
      stop(`${rs(p.paid)} is already paid on this purchase, so the amount can't go below that.`);
    t.update(ref, {
      sizes: n.sizes,
      qty,
      price: n.price,
      amount,
      billNo: n.billNo,
      ...(hasPay ? { due: r2(amount - p.paid) } : {}),
      date: n.date,
      note: n.note,
      sellPrice: n.sellPrice,
    });
    log(
      t,
      'Edit',
      `Edited purchase of ${shoe(p)}: was ${pairs(p.qty)} at ${rs(p.price)} (${sizeText(p.sizes)}, ${showDate(p.date)}), now ${pairs(qty)} at ${rs(n.price)} (${sizeText(n.sizes)}, ${showDate(n.date)})${(p.billNo || '') !== n.billNo ? `. Bill no. ${p.billNo || 'none'} → ${n.billNo || 'none'}` : ''}`,
    );
  });
}
