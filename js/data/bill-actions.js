// Bill totals and GST, saving bills, payments, returns and cancelling.

import { key, pairs, r2, rs, shoe, sizeText, stop, total } from '../core/helpers.js';
import { D, log, stamp, tx } from '../core/database.js';
import { S } from '../core/state.js';
import { serverTimestamp } from '../../firebase/firebase.js';

// Discount is a fixed rupee amount taken off the shoes total. GST (when on) is worked out after the discount.
export function billMath(lines, gst, discount = 0) {
  const sub = r2(lines.reduce((a, l) => a + r2((l.qty - total(l.ret)) * l.rate), 0));
  const disc = Math.min(sub, Math.max(0, r2(+discount || 0)));
  const taxable = r2(sub - disc);
  const half = gst?.on ? r2((taxable * gst.rate) / 200) : 0;
  const tax = !gst?.on ? 0 : gst.inter ? r2((taxable * gst.rate) / 100) : r2(half * 2);
  return { sub, disc, taxable, half, tax, net: r2(taxable + tax) };
}

export const balance = (net, paid) => ({
  due: Math.max(0, r2(net - paid)),
  refund: Math.max(0, r2(paid - net)),
});

export async function saveBill(ref, b) {
  let out;
  await tx(async (t) => {
    const cRef = D('counters', 'bill');
    const [done, cnt, ...its] = await Promise.all([
      t.get(ref),
      t.get(cRef),
      ...b.lines.map((l) => t.get(D('items', l.itemId))),
    ]);
    if (done.exists()) {
      out = { id: ref.id, ...done.data() };
      return;
    }
    its.forEach((s, i) => {
      const l = b.lines[i],
        d = s.data();
      if (!d) stop(`${shoe(l)} is no longer in the inventory.`);
      for (const z in l.sizes)
        if (l.sizes[z] > (d.sizes[z] || 0))
          stop(
            `Not enough stock: ${shoe(l)}, size ${z} has only ${pairs(d.sizes[z] || 0)}, but the bill has ${l.sizes[z]}.`,
          );
    });
    const seq = cnt.exists() ? cnt.data().next : 1,
      prefix = S.settings.billPrefix,
      billNo = prefix + seq;
    const m = billMath(b.lines, b.gst, b.discount),
      qty = b.lines.reduce((a, l) => a + l.qty, 0),
      ck = key(b.client.name);
    its.forEach((s, i) => {
      const l = b.lines[i],
        d = s.data(),
        sizes = { ...d.sizes };
      for (const z in l.sizes) sizes[z] -= l.sizes[z];
      t.update(s.ref, { sizes, total: d.total - l.qty, sold: d.sold + l.qty, lastRate: l.rate });
    });
    const sale = {
      billNo,
      billSeq: seq,
      billPrefix: prefix,
      date: b.date,
      client: b.client,
      clientKey: ck,
      lines: b.lines,
      gst: b.gst,
      discount: m.disc,
      discountNote: b.discountNote,
      qty,
      gross: m.net,
      net: m.net,
      paid: b.paid,
      ...balance(m.net, b.paid),
      status: 'active',
      payments: b.paid > 0 ? [{ amount: b.paid, mode: b.mode, date: b.date, byName: S.me.name }] : [],
      ...stamp(),
    };
    t.set(ref, sale);
    cnt.exists() ? t.update(cRef, { next: seq + 1 }) : t.set(cRef, { next: seq + 1 });
    t.set(D('clients', ck), b.client);
    log(
      t,
      'Sale',
      `Bill ${billNo} to ${b.client.name}: ${pairs(qty)}, ${rs(m.net)}${m.disc ? ` after ${rs(m.disc)} discount${b.discountNote ? ' (' + b.discountNote + ')' : ''}` : ''}, paid ${rs(b.paid)}. ${b.lines.map((l) => `${shoe(l)}: ${sizeText(l.sizes)}`).join('; ')}`,
    );
    out = { id: ref.id, ...sale };
  });
  return out;
}

export async function addPayment(id, amount, mode, date, refund) {
  await tx(async (t) => {
    const ref = D('sales', id),
      b = (await t.get(ref)).data();
    if (refund ? amount > b.refund : amount > b.due)
      stop(`The amount can't be more than ${rs(refund ? b.refund : b.due)}.`);
    const paid = r2(b.paid + (refund ? -amount : amount));
    t.update(ref, {
      payments: [...b.payments, { amount: refund ? -amount : amount, mode, date, byName: S.me.name }],
      paid,
      ...balance(b.net, paid),
    });
    log(
      t,
      'Payment',
      refund
        ? `Refunded ${rs(amount)} to ${b.client.name} (${mode}) for bill ${b.billNo}`
        : `Received ${rs(amount)} from ${b.client.name} (${mode}) for bill ${b.billNo}. Still due ${rs(balance(b.net, paid).due)}`,
    );
  });
}

export async function putBack(id, asked) {
  // asked = null cancels the whole bill; otherwise [{size: pairs}] per line
  await tx(async (t) => {
    const ref = D('sales', id),
      b = (await t.get(ref)).data();
    if (b.status === 'cancelled') stop('This bill is already cancelled.');
    const back = b.lines.map((l, i) => {
      if (asked) return asked[i] || {};
      const o = {};
      for (const s in l.sizes) o[s] = l.sizes[s] - (l.ret?.[s] || 0);
      return o;
    });
    const its = await Promise.all(b.lines.map((l) => t.get(D('items', l.itemId))));
    const lines = b.lines.map((l, i) => {
      const d = its[i].data(),
        n = total(back[i]);
      if (!n) return l;
      if (!d) stop(`${shoe(l)} is missing from the inventory.`);
      const sizes = { ...d.sizes },
        ret = { ...(l.ret || {}) };
      for (const s in back[i]) {
        ret[s] = (ret[s] || 0) + back[i][s];
        sizes[s] = (sizes[s] || 0) + back[i][s];
        if (ret[s] > l.sizes[s])
          stop(`${shoe(l)}, size ${s}: only ${pairs(l.sizes[s] - (l.ret?.[s] || 0))} can be returned.`);
      }
      t.update(its[i].ref, { sizes, total: d.total + n, sold: d.sold - n });
      return asked ? { ...l, ret } : l;
    });
    const n = back.reduce((a, o) => a + total(o), 0);
    if (asked && !n) stop('Enter how many pairs came back.');
    const m = billMath(lines, b.gst, b.discount),
      net = asked ? m.net : 0,
      bal = balance(net, b.paid);
    t.update(ref, {
      lines,
      net,
      ...(asked && m.disc !== (b.discount || 0) ? { discount: m.disc } : {}),
      ...bal,
      ...(asked ? {} : { status: 'cancelled', cancelledBy: S.me.name, cancelledAt: serverTimestamp() }),
    });
    log(
      t,
      asked ? 'Return' : 'Cancel',
      `${asked ? 'Return on' : 'Cancelled'} bill ${b.billNo} (${b.client.name}): ${pairs(n)} back in stock.` +
        (asked
          ? ' ' +
            b.lines
              .map((l, i) => (total(back[i]) ? `${shoe(l)}: ${sizeText(back[i])}` : ''))
              .filter(Boolean)
              .join('; ') +
            '.'
          : '') +
        (bal.refund ? ` To refund ${rs(bal.refund)}.` : ''),
    );
  });
}
