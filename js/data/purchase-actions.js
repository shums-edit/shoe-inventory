// Saving and editing purchases, with the stock change. Deleting is in bin-actions.js (recycle bin).

import { itemId, key, pairs, r2, rs, shoe, showDate, sizeText, stop, total } from '../core/helpers.js';
import { C, D, log, stamp, tx } from '../core/database.js';
import { getDocs, query, where } from '../../firebase/firebase.js';
import { S } from '../core/state.js';

// One purchase = one or more articles from the same manufacturer, saved together.
// refs: one new purchase document per article. lines: the articles. c: what they share
// (manufacturer, bill no., date, note, paid now). Paid now is spread over the articles in order,
// and saved as one payment (its id is the purchase's), so it shows and deletes as one.
export async function savePurchases(refs, lines, c) {
  const entry = refs[0].id,
    ids = lines.map((l) => itemId(l.category, l.brand, l.code, l.colour));
  if (new Set(ids).size !== ids.length) stop('The same article is added twice in this purchase.');
  await tx(async (t) => {
    const bKeys = [...new Set(lines.map((l) => key(l.brand)).filter(Boolean))],
      cKeys = [...new Set(lines.map((l) => key(l.colour)))],
      mRef = c.mfrCode ? D('manufacturers', key(c.mfrCode)) : null;
    const [done, its, brs, cos, mf] = await Promise.all([
      t.get(refs[0]),
      Promise.all(ids.map((id) => t.get(D('items', id)))),
      Promise.all(bKeys.map((k) => t.get(D('brands', k)))),
      Promise.all(cKeys.map((k) => t.get(D('colours', k)))),
      mRef ? t.get(mRef) : null,
    ]);
    if (done.exists()) return; // a retry after a slow connection never adds stock twice
    const br = new Map(bKeys.map((k, i) => [k, brs[i]])),
      co = new Map(cKeys.map((k, i) => [k, cos[i]]));
    for (const l of lines)
      if (l.newBrand && br.get(key(l.brand))?.exists())
        stop(`${br.get(key(l.brand)).data().name} already exists. Pick it from the list.`);
    const made = new Set();
    // One manufacturer code, one manufacturer: a saved name always wins.
    let manufacturer = c.manufacturer || '';
    if (mRef) {
      const saved = mf.exists() ? mf.data().name : null;
      if (saved) manufacturer = saved;
      else if (mf.exists() && manufacturer) t.update(mRef, { name: manufacturer });
      else if (!mf.exists()) t.set(mRef, { code: c.mfrCode, name: manufacturer, ...stamp() });
    }
    const totalAmt = r2(lines.reduce((a, l) => a + total(l.sizes) * l.price, 0));
    let left = r2(Math.min(c.paidNow || 0, totalAmt));
    const paidAll = left,
      at = Date.now(),
      words = [];
    lines.forEach((l, i) => {
      const qty = total(l.sizes),
        bk = key(l.brand),
        brand = bk && br.get(bk).exists() ? br.get(bk).data().name : l.brand,
        ck = key(l.colour),
        colour = co.get(ck).exists() ? co.get(ck).data().name : l.colour;
      if (bk && !br.get(bk).exists() && !made.has('b' + bk)) {
        made.add('b' + bk);
        t.set(D('brands', bk), { name: brand, ...stamp() });
        log(t, 'Purchase', `Created new brand ${brand}`);
      }
      if (!co.get(ck).exists() && !made.has('c' + ck)) {
        made.add('c' + ck);
        t.set(D('colours', ck), { name: colour, ...stamp() });
      }
      const mfrFields = {
        manufacturer,
        mfrCode: c.mfrCode || '',
        ...(l.sellPrice > 0 ? { sellPrice: l.sellPrice } : {}),
      };
      const it = its[i],
        iRef = D('items', ids[i]);
      if (it.exists()) {
        const d = it.data(),
          sizes = { ...d.sizes };
        for (const s in l.sizes) sizes[s] = (sizes[s] || 0) + l.sizes[s];
        t.update(iRef, {
          sizes,
          total: d.total + qty,
          purchased: d.purchased + qty,
          lastCost: l.price,
          ...mfrFields,
        });
      } else
        t.set(iRef, {
          category: l.category,
          brand,
          brandKey: key(brand),
          code: l.code,
          colour,
          colourKey: key(colour),
          sizes: l.sizes,
          total: qty,
          purchased: qty,
          sold: 0,
          lastCost: l.price,
          lastRate: 0,
          sellPrice: 0,
          ...mfrFields,
        });
      const amount = r2(qty * l.price),
        part = r2(Math.min(left, amount));
      left = r2(left - part);
      t.set(refs[i], {
        itemId: ids[i],
        entry,
        category: l.category,
        brand,
        code: l.code,
        colour,
        manufacturer,
        mfrCode: c.mfrCode || '',
        sellPrice: l.sellPrice || 0,
        sizes: l.sizes,
        qty,
        price: l.price,
        amount,
        billNo: c.billNo || '',
        paid: part,
        due: r2(amount - part),
        payments: part
          ? [{ amount: part, mode: c.payMode || 'Cash', date: c.date, at, byName: S.me.name, pid: entry }]
          : [],
        date: c.date,
        note: c.note || '',
        ...stamp(),
      });
      words.push(
        `${shoe({ brand, code: l.code, colour, category: l.category })}: ${pairs(qty)} at ${rs(l.price)} each${l.sellPrice ? `, selling price ${rs(l.sellPrice)}` : ''} (${sizeText(l.sizes)})`,
      );
    });
    const pairsAll = lines.reduce((a, l) => a + total(l.sizes), 0);
    log(
      t,
      'Purchase',
      `Purchased ${lines.length === 1 ? '' : lines.length + ' articles, '}${pairs(pairsAll)}${manufacturer ? ' from ' + manufacturer : ''}${c.mfrCode ? ' · ' + c.mfrCode : ''}${c.billNo ? `, bill no. ${c.billNo}` : ''}. ${words.join('; ')}. Amount ${rs(totalAmt)}, ${paidAll ? `paid now ${rs(paidAll)} (${c.payMode || 'Cash'}), due ${rs(r2(totalAmt - paidAll))}` : 'not paid yet'}`,
    );
  });
}

// One article on its own (kept for anything that saves a single article).
export const savePurchase = (ref, p) => savePurchases([ref], [p], p);

// Edit one article. Bill no., date and note belong to the whole purchase, so a change to them
// is made on every article of that purchase.
export async function editPurchase(id, n, entry) {
  const others = entry
    ? (await getDocs(query(C('purchases'), where('entry', '==', entry)))).docs.map((d) => d.id).filter((x) => x !== id)
    : [];
  await tx(async (t) => {
    const ref = D('purchases', id),
      pd = await t.get(ref);
    if (!pd.exists()) stop('This purchase was already deleted.');
    const p = pd.data(),
      iRef = D('items', p.itemId),
      d = (await t.get(iRef)).data(),
      sibs = (await Promise.all(others.map((x) => t.get(D('purchases', x))))).filter((x) => x.exists());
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
    const shared = (p.billNo || '') !== n.billNo || p.date !== n.date || (p.note || '') !== n.note;
    if (shared) sibs.forEach((x) => t.update(x.ref, { billNo: n.billNo, date: n.date, note: n.note }));
    log(
      t,
      'Edit',
      `Edited purchase of ${shoe(p)}: was ${pairs(p.qty)} at ${rs(p.price)} (${sizeText(p.sizes)}, ${showDate(p.date)}), now ${pairs(qty)} at ${rs(n.price)} (${sizeText(n.sizes)}, ${showDate(n.date)})${(p.billNo || '') !== n.billNo ? `. Bill no. ${p.billNo || 'none'} → ${n.billNo || 'none'}` : ''}${shared && sibs.length ? `. Bill no., date and note also changed on the other ${sibs.length} ${sibs.length === 1 ? 'article' : 'articles'} of this purchase` : ''}`,
    );
  });
}
