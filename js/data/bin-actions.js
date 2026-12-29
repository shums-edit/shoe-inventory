// Recycle bin: deleted purchases and bills wait here. Admins can restore them or delete them for good.
// Stock is always kept right: deleting a purchase takes its pairs out, deleting a bill puts its pairs back,
// and restoring does the opposite.

import { serverTimestamp } from '../../firebase/firebase.js';
import { D, log, tx } from '../core/database.js';
import { pairs, rs, shoe, sizeText, stop, total } from '../core/helpers.js';
import { S } from '../core/state.js';

const binEntry = (kind, id, data, extra = {}) => ({
  kind,
  docId: id,
  data,
  ...extra,
  deletedBy: S.user.uid,
  deletedByName: S.me.name,
  deletedAt: serverTimestamp(),
});

// Pairs of a bill line that are still sold (not returned).
const stillSold = (l) => {
  const o = {};
  for (const s in l.sizes) o[s] = l.sizes[s] - (l.ret?.[s] || 0);
  return o;
};

// Delete one article, or a whole purchase (all its articles) at once. Each goes to the recycle bin.
export const binPurchase = (id) => binPurchases([id]);

export async function binPurchases(ids) {
  await tx(async (t) => {
    const pds = await Promise.all(ids.map((id) => t.get(D('purchases', id))));
    if (pds.some((x) => !x.exists())) stop('This purchase was already deleted.');
    const ps = pds.map((x, i) => ({ id: ids[i], ...x.data() })),
      itemIds = [...new Set(ps.map((p) => p.itemId))],
      its = await Promise.all(itemIds.map((x) => t.get(D('items', x)))),
      items = new Map(itemIds.map((x, i) => [x, { ...its[i].data() }]));
    for (const p of ps) {
      const d = items.get(p.itemId);
      d.sizes = { ...d.sizes };
      for (const s in p.sizes) {
        d.sizes[s] = (d.sizes[s] || 0) - p.sizes[s];
        if (d.sizes[s] < 0) stop(`Can't delete: some size ${s} pairs of ${shoe(p)} from this purchase are already sold.`);
      }
      d.purchased -= p.qty;
      d.total -= p.qty;
      d.lastBin = 'p_' + p.id;
    }
    items.forEach((d, x) =>
      t.update(D('items', x), { sizes: d.sizes, purchased: d.purchased, total: d.total, lastBin: d.lastBin }),
    );
    for (const p of ps) {
      const { id, ...data } = p;
      t.set(D('bin', 'p_' + id), binEntry('purchase', id, data));
      t.delete(D('purchases', id));
      log(
        t,
        'Recycle bin',
        `Deleted purchase of ${pairs(p.qty)} of ${shoe(p)} (${sizeText(p.sizes)}) at ${rs(p.price)}. Moved to the recycle bin.`,
      );
    }
  });
}

export async function binBill(id) {
  await tx(async (t) => {
    const ref = D('sales', id),
      sd = await t.get(ref);
    if (!sd.exists()) stop('This bill was already deleted.');
    const b = sd.data(),
      active = b.status === 'active',
      binId = 'b_' + id,
      its = active ? await Promise.all(b.lines.map((l) => t.get(D('items', l.itemId)))) : [];
    let back = 0;
    b.lines.forEach((l, i) => {
      if (!active) return;
      const d = its[i].data(),
        put = stillSold(l),
        n = total(put);
      if (!d || !n) return;
      const sizes = { ...d.sizes };
      for (const s in put) sizes[s] = (sizes[s] || 0) + put[s];
      t.update(its[i].ref, { sizes, total: d.total + n, sold: d.sold - n, lastBin: binId });
      back += n;
    });
    t.set(D('bin', binId), binEntry('bill', id, b, { wasActive: active }));
    t.delete(ref);
    log(
      t,
      'Recycle bin',
      `Deleted bill ${b.billNo} (${b.client.name}, ${rs(b.net)}). Moved to the recycle bin.${back ? ` ${pairs(back)} back in stock.` : ''}`,
    );
  });
}

export async function restoreFromBin(binId) {
  await tx(async (t) => {
    const ref = D('bin', binId),
      bd = await t.get(ref);
    if (!bd.exists()) stop('This item is no longer in the recycle bin.');
    const e = bd.data(),
      x = e.data;
    if (e.kind === 'purchase') {
      const iRef = D('items', x.itemId),
        it = await t.get(iRef),
        dRef = D('purchases', e.docId);
      if (it.exists()) {
        const d = it.data(),
          sizes = { ...d.sizes };
        for (const s in x.sizes) sizes[s] = (sizes[s] || 0) + x.sizes[s];
        t.update(iRef, { sizes, purchased: d.purchased + x.qty, total: d.total + x.qty });
      } else
        t.set(iRef, {
          category: x.category || '',
          brand: x.brand,
          brandKey: x.itemId.split('~')[1].replace(/^-$/, ''),
          code: x.code,
          colour: x.colour,
          colourKey: x.itemId.split('~')[3],
          sizes: { ...x.sizes },
          total: x.qty,
          purchased: x.qty,
          sold: 0,
          lastCost: x.price,
          lastRate: 0,
          manufacturer: x.manufacturer || '',
          mfrCode: x.mfrCode || '',
          sellPrice: x.sellPrice || 0,
        });
      t.set(dRef, x);
      log(t, 'Recycle bin', `Restored purchase of ${pairs(x.qty)} of ${shoe(x)}. Stock added back.`);
    } else {
      const lines = e.wasActive ? x.lines : [],
        its = await Promise.all(lines.map((l) => t.get(D('items', l.itemId))));
      const changes = new Map();
      lines.forEach((l, i) => {
        const d = its[i].data(),
          take = stillSold(l),
          n = total(take);
        if (!n) return;
        if (!d) stop(`Can't restore: ${shoe(l)} is no longer in the inventory.`);
        const c = changes.get(l.itemId) || { ref: its[i].ref, d, sizes: { ...d.sizes }, n: 0 };
        for (const s in take) {
          c.sizes[s] = (c.sizes[s] || 0) - take[s];
          if (c.sizes[s] < 0)
            stop(`Can't restore: ${shoe(l)}, size ${s} has only ${pairs(d.sizes[s] || 0)} in stock now.`);
        }
        c.n += n;
        changes.set(l.itemId, c);
      });
      changes.forEach((c) =>
        t.update(c.ref, { sizes: c.sizes, total: c.d.total - c.n, sold: c.d.sold + c.n }),
      );
      t.set(D('sales', e.docId), x);
      log(
        t,
        'Recycle bin',
        `Restored bill ${x.billNo} (${x.client.name}, ${rs(x.net)}).${e.wasActive ? ' Pairs taken out of stock again.' : ''}`,
      );
    }
    t.delete(ref);
  });
}

export async function destroyFromBin(entries) {
  for (let i = 0; i < entries.length; i += 400) {
    const part = entries.slice(i, i + 400);
    await tx(async (t) => {
      part.forEach((e) => t.delete(D('bin', e.id)));
      log(
        t,
        'Recycle bin',
        `Permanently deleted ${part.length} ${part.length === 1 ? 'item' : 'items'} from the recycle bin: ${part.map((e) => (e.kind === 'bill' ? 'bill ' + e.data.billNo : 'purchase of ' + shoe(e.data))).join('; ')}`.slice(
          0,
          1400,
        ),
      );
    });
  }
}
