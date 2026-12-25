// Ledger figures: everything worked out from purchases and bills, grouped by manufacturer.
// Payments on a bill are split between its manufacturers by their share of the bill, in whole rupees.

import { getDocs } from '../../firebase/firebase.js';
import { C } from '../core/database.js';
import { r2, total } from '../core/helpers.js';
import { liveItems } from '../core/state.js';
import { groupKey, groupLabel, groupName, mfrCodeOf } from '../core/manufacturer.js';
import { billMath, discOf } from './bill-actions.js';

// Split a whole-rupee amount by weights. Leftover rupees go to the biggest shares first.
export function splitWhole(amount, weights) {
  const tot = weights.reduce((a, w) => a + w, 0),
    whole = Math.round(amount);
  if (!tot || !whole) return weights.map(() => 0);
  const raw = weights.map((w) => (whole * w) / tot),
    out = raw.map(Math.floor);
  let left = whole - out.reduce((a, x) => a + x, 0);
  raw
    .map((x, i) => [x - Math.floor(x), weights[i], i])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1])
    .forEach(([, , i]) => left > 0 && (out[i]++, left--));
  return out;
}

const lineAmount = (l) => r2((l.qty - total(l.ret)) * l.rate);

function newGroup(k, x) {
  return {
    key: k,
    label: groupLabel(x),
    code: x.mfrCode || mfrCodeOf(x.code),
    name: groupName(x),
    purchases: [],
    sales: [],
    invested: 0,
    pairsBought: 0,
    billed: 0,
    discount: 0,
    paid: 0,
    due: 0,
    pairsSold: 0,
    stock: 0,
  };
}

export async function loadLedger() {
  const [ps, ss] = await Promise.all([getDocs(C('purchases')), getDocs(C('sales'))]);
  const purchases = ps.docs.map((d) => ({ id: d.id, ...d.data() })),
    sales = ss.docs.map((d) => ({ id: d.id, ...d.data() }));
  return buildLedger(purchases, sales);
}

export function buildLedger(purchases, sales) {
  const groups = new Map(),
    days = new Map(),
    lines = [];
  const grp = (x) => {
    const k = groupKey(x);
    if (!groups.has(k)) groups.set(k, newGroup(k, x));
    return groups.get(k);
  };
  const day = (d) => {
    if (!days.has(d))
      days.set(d, { invested: 0, sold: 0, discount: 0, purchases: [], sales: [], discounts: [] });
    return days.get(d);
  };
  const totals = { invested: 0, sold: 0, discount: 0, earned: 0, codeDiscount: 0, allDiscount: 0 };

  for (const p of purchases) {
    const g = grp(p);
    g.purchases.push(p);
    g.invested = r2(g.invested + p.amount);
    g.pairsBought += p.qty;
    totals.invested = r2(totals.invested + p.amount);
    const dd = day(p.date);
    dd.invested = r2(dd.invested + p.amount);
    dd.purchases.push(p);
  }

  for (const b of sales) {
    if (b.status === 'cancelled') continue;
    const m = billMath(b.lines, b.gst, discOf(b)),
      codeDisc = {};
    m.applied.forEach((d) => d.target !== 'all' && (codeDisc[d.target] = d.amount));
    totals.sold = r2(totals.sold + m.sub);
    totals.discount = r2(totals.discount + m.disc);
    totals.codeDiscount = r2(totals.codeDiscount + m.codeDisc);
    totals.allDiscount = r2(totals.allDiscount + m.allDisc);
    const dd = day(b.date);
    dd.sold = r2(dd.sold + m.sub);
    dd.discount = r2(dd.discount + m.disc);
    dd.sales.push({ bill: b, m });
    m.applied.forEach((d) => dd.discounts.push({ bill: b, ...d }));

    // This bill's part for each manufacturer: its lines, minus discounts on its own codes.
    const parts = new Map();
    const codeSeen = new Set();
    for (const l of b.lines) {
      const k = groupKey(l),
        amt = lineAmount(l),
        n = l.qty - total(l.ret);
      if (!parts.has(k)) parts.set(k, { g: grp(l), billed: 0, discount: 0, pairs: 0, codes: [] });
      const pt = parts.get(k);
      pt.billed = r2(pt.billed + amt);
      pt.pairs += n;
      if (l.code && !pt.codes.includes(l.code)) pt.codes.push(l.code);
      if (l.code && codeDisc[l.code] && !codeSeen.has(l.code)) {
        pt.discount = r2(pt.discount + codeDisc[l.code]);
        codeSeen.add(l.code);
      }
      lines.push({ bill: b, line: l, key: k, amount: amt, pairs: n });
    }
    const list = [...parts.values()],
      weights = list.map((pt) => Math.max(0, r2(pt.billed - pt.discount))),
      paidSplit = splitWhole(Math.min(b.paid, b.net), weights),
      dueSplit = splitWhole(b.due, weights);
    list.forEach((pt, i) => {
      const g = pt.g;
      g.sales.push({
        bill: b,
        billed: pt.billed,
        discount: pt.discount,
        pairs: pt.pairs,
        codes: pt.codes,
        paid: paidSplit[i],
        due: dueSplit[i],
        share: weights[i],
      });
      g.billed = r2(g.billed + pt.billed);
      g.discount = r2(g.discount + pt.discount);
      g.paid += paidSplit[i];
      g.due += dueSplit[i];
      g.pairsSold += pt.pairs;
    });
  }

  for (const i of liveItems()) {
    const g = groups.get(groupKey(i));
    if (g) g.stock += i.total;
  }
  totals.earned = r2(totals.sold - totals.discount);
  const sorted = [...groups.values()].sort(
    (a, b) =>
      (a.key === 'none') - (b.key === 'none') ||
      (a.name || '~').localeCompare(b.name || '~', 'en') ||
      String(a.code).localeCompare(String(b.code), 'en', { numeric: true }),
  );
  sorted.forEach((g) => {
    g.purchases.sort((a, b) => b.date.localeCompare(a.date));
    g.sales.sort(
      (a, b) => b.bill.date.localeCompare(a.bill.date) || (b.bill.billSeq || 0) - (a.bill.billSeq || 0),
    );
  });
  return {
    groups: sorted,
    days,
    totals,
    lines,
    purchases,
    sales: sales.filter((b) => b.status !== 'cancelled'),
  };
}

export const findGroups = (L, q) => {
  const k = String(q || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!k) return L.groups;
  return L.groups.filter(
    (g) =>
      String(g.code)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '') === k ||
      String(g.code).toLowerCase().startsWith(k) ||
      g.name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .includes(k),
  );
};
