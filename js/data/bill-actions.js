// Bill totals and GST, saving bills, payments, returns and cancelling.

import { key, pairs, r2, rs, shoe, showDate, sizeText, stop, total } from '../core/helpers.js';
import { D, log, stamp, tx } from '../core/database.js';
import { S } from '../core/state.js';
import { serverTimestamp } from '../../firebase/firebase.js';

// Discounts are given per pair on each item (line.dpp). Bills made before that kept discounts as a list
// ("all items" or one code), or as a single number; those still count the same way.
export const toDiscList = (d, note = '') =>
  Array.isArray(d)
    ? d.filter((x) => x && x.target && +x.amount > 0)
    : +d > 0
      ? [{ target: 'all', amount: +d, note: note || '' }]
      : [];
export const discOf = (b) => (b.discounts ? toDiscList(b.discounts) : toDiscList(b.discount, b.discountNote));

export const lineAmount = (l) => r2((l.qty - total(l.ret)) * l.rate);
// Discount on an item: discount per pair × pairs still sold (returns reduce it by themselves).
export const lineDiscount = (l) => r2((l.qty - total(l.ret)) * (+l.dpp || 0));

// Amount of each code in the bill (after returns), used for per-code discounts.
export const codeAmounts = (lines) => {
  const o = {};
  lines.forEach((l) => l.code && (o[l.code] = r2((o[l.code] || 0) + lineAmount(l))));
  return o;
};

// GST (when on) is worked out after the discounts.
// Miscellaneous charges (plastic, bags, boxes) on a bill: an amount and a note.
export const miscOf = (b) => ({ amount: r2(+b?.misc?.amount || 0), note: b?.misc?.note || '' });

// Everything about a saved bill's money in one call.
export const billTotals = (b, lines = b.lines) => billMath(lines, b.gst, discOf(b), miscOf(b).amount);

export function billMath(lines, gst, discounts = [], misc = 0) {
  const sub = r2(lines.reduce((a, l) => a + lineAmount(l), 0));
  const list = toDiscList(discounts),
    byCode = codeAmounts(lines),
    amt = new Map();
  let codeDisc = 0;
  for (const d of list)
    if (d.target !== 'all') {
      const a = Math.min(r2(+d.amount), byCode[d.target] || 0);
      if (a > 0) (amt.set(d, a), (codeDisc = r2(codeDisc + a)));
    }
  const all = list.find((d) => d.target === 'all');
  const allDisc = all ? Math.max(0, Math.min(r2(+all.amount), r2(sub - codeDisc))) : 0; // older bills only
  if (allDisc > 0) amt.set(all, allDisc);
  const applied = list
    .filter((d) => amt.has(d))
    .map((d) => ({ target: d.target, amount: amt.get(d), note: d.note || '' }));
  const itemDisc = r2(lines.reduce((a, l) => a + lineDiscount(l), 0));
  const disc = r2(itemDisc + codeDisc + allDisc);
  const extra = Math.max(0, r2(+misc || 0));
  const taxable = r2(sub - disc + extra);
  const half = gst?.on ? r2((taxable * gst.rate) / 200) : 0;
  const tax = !gst?.on ? 0 : gst.inter ? r2((taxable * gst.rate) / 100) : r2(half * 2);
  return {
    sub,
    disc,
    itemDisc,
    codeDisc,
    allDisc,
    applied,
    misc: extra,
    taxable,
    half,
    tax,
    net: r2(taxable + tax),
  };
}

// "Rs 200 discount on 111-429 (note), Rs 500 discount on all items"
export const discText = (list) =>
  list
    .map(
      (d) =>
        `${rs(d.amount)} discount on ${d.target === 'all' ? 'all items' : d.target}${d.note ? ' (' + d.note + ')' : ''}`,
    )
    .join(', ');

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
    const m = billMath(b.lines, b.gst, b.discounts, miscOf(b).amount),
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
      discounts: m.applied,
      misc: miscOf(b),
      discount: m.disc,
      discountNote: m.applied
        .map((d) => d.note)
        .filter(Boolean)
        .join('; '),
      qty,
      gross: m.net,
      net: m.net,
      paid: b.paid,
      ...balance(m.net, b.paid),
      status: 'active',
      payments: b.paid > 0 ? [{ amount: b.paid, mode: b.mode, date: b.date, at: Date.now(), byName: S.me.name }] : [],
      ...stamp(),
    };
    t.set(ref, sale);
    cnt.exists() ? t.update(cRef, { next: seq + 1 }) : t.set(cRef, { next: seq + 1 });
    t.set(D('clients', ck), b.client);
    log(
      t,
      'Sale',
      `Bill ${billNo} to ${b.client.name}: ${pairs(qty)}, ${rs(m.net)}${m.disc ? ` after ${rs(m.disc)} discount` : ''}${m.misc ? `, with ${rs(m.misc)} other charges${miscOf(b).note ? ' (' + miscOf(b).note + ')' : ''}` : ''}, paid ${rs(b.paid)}. ${b.lines.map((l) => `${shoe(l)}: ${sizeText(l.sizes)}${l.dpp ? ` (discount ${rs(l.dpp)} per pair)` : ''}`).join('; ')}`,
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
      payments: [...b.payments, { amount: refund ? -amount : amount, mode, date, at: Date.now(), byName: S.me.name }],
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

// Admins only: delete a payment typed by mistake. The bill's paid and due go back to what they were.
// `was` is the payment as shown on screen, so a payment changed meanwhile is never deleted by mistake.
export async function deletePayment(id, i, was) {
  await tx(async (t) => {
    const ref = D('sales', id),
      b = (await t.get(ref)).data(),
      p = b?.payments?.[i];
    if (!p || p.amount !== was.amount || p.date !== was.date || (p.at || 0) !== (was.at || 0))
      stop('This payment has changed. Close the bill and open it again.');
    const payments = b.payments.filter((_, k) => k !== i),
      paid = r2(payments.reduce((a, x) => a + x.amount, 0));
    t.update(ref, { payments, paid, ...balance(b.net, paid) });
    log(
      t,
      'Payment deleted',
      `Deleted ${p.amount < 0 ? 'refund' : 'payment'} of ${rs(Math.abs(p.amount))} (${p.mode}, ${showDate(p.date)}) on bill ${b.billNo} of ${b.client.name}. Paid now ${rs(paid)}, ${balance(b.net, paid).refund ? `to refund ${rs(balance(b.net, paid).refund)}` : `due ${rs(balance(b.net, paid).due)}`}`,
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
    const m = billTotals(b, lines),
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
