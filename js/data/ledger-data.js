// Ledger figures: everything worked out from purchases and bills, grouped by manufacturer.
// Payments on a bill are split between its manufacturers by their share of the bill, in whole rupees.

import { getDocs } from '../../firebase/firebase.js';
import { C } from '../core/database.js';
import { r2, total } from '../core/helpers.js';
import { liveItems } from '../core/state.js';
import { groupKey, groupLabel, groupName, mfrCodeOf } from '../core/manufacturer.js';
import { billTotals, lineAmount, lineDiscount } from './bill-actions.js';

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
    entries: [],
    billed: 0,
    discount: 0,
    share: 0,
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
    clients = new Map(),
    days = new Map();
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
  const totals = { invested: 0, sold: 0, discount: 0, earned: 0, codeDiscount: 0, allDiscount: 0, misc: 0 };

  for (const p of purchases) {
    const g = grp(p);
    g.purchases.push(p);
    g.entries.push({ date: p.date, kind: 'purchase', p, invested: p.amount });
    g.invested = r2(g.invested + p.amount);
    g.pairsBought += p.qty;
    totals.invested = r2(totals.invested + p.amount);
    const dd = day(p.date);
    dd.invested = r2(dd.invested + p.amount);
    dd.purchases.push(p);
  }

  for (const b of sales) {
    // ---- client ledger: every bill (cancelled ones too, for their refunds) and every payment ----
    const ck = b.clientKey || b.client.name.toLowerCase();
    if (!clients.has(ck))
      clients.set(ck, {
        key: ck,
        name: b.client.name,
        phone: b.client.phone || '',
        entries: [],
        billed: 0,
        discount: 0,
        received: 0,
        due: 0,
        refund: 0,
        bills: 0,
      });
    const cl = clients.get(ck),
      cancelled = b.status === 'cancelled',
      m = billTotals(b);
    if (b.client.phone) cl.phone = b.client.phone;
    cl.entries.push({
      date: b.date,
      kind: 'bill',
      bill: b,
      amount: cancelled ? 0 : b.net,
      discount: cancelled ? 0 : m.disc,
      cancelled,
    });
    b.payments.forEach((pm) =>
      cl.entries.push({ date: pm.date, kind: 'payment', bill: b, amount: pm.amount, mode: pm.mode }),
    );
    cl.bills++;
    if (!cancelled) {
      cl.billed = r2(cl.billed + b.net);
      cl.discount = r2(cl.discount + m.disc);
      cl.due = r2(cl.due + b.due);
    }
    cl.received = r2(cl.received + b.paid);
    cl.refund = r2(cl.refund + b.refund);
    if (cancelled) continue;

    // ---- overall totals and calendar ----
    const codeDisc = {};
    m.applied.forEach((d) => d.target !== 'all' && (codeDisc[d.target] = d.amount));
    totals.sold = r2(totals.sold + m.sub);
    totals.discount = r2(totals.discount + m.disc);
    totals.codeDiscount = r2(totals.codeDiscount + m.codeDisc + m.itemDisc);
    totals.allDiscount = r2(totals.allDiscount + m.allDisc);
    totals.misc = r2(totals.misc + m.misc);
    const dd = day(b.date);
    dd.sold = r2(dd.sold + m.sub);
    dd.discount = r2(dd.discount + m.disc);
    dd.sales.push({ bill: b, m });
    m.applied.forEach((d) => dd.discounts.push({ bill: b, ...d }));
    b.lines.forEach(
      (l) =>
        lineDiscount(l) &&
        dd.discounts.push({
          bill: b,
          target: l.code || [l.brand, l.colour].filter(Boolean).join(' '),
          amount: lineDiscount(l),
          note: `Rs ${l.dpp} per pair`,
        }),
    );

    // ---- this bill's part for each manufacturer: its lines, minus discounts on its own codes ----
    const parts = new Map(),
      codeSeen = new Set();
    for (const l of b.lines) {
      const k = groupKey(l);
      if (!parts.has(k)) parts.set(k, { g: grp(l), billed: 0, discount: 0, pairs: 0, codes: [] });
      const pt = parts.get(k);
      pt.billed = r2(pt.billed + lineAmount(l));
      pt.discount = r2(pt.discount + lineDiscount(l));
      pt.pairs += l.qty - total(l.ret);
      if (l.code && !pt.codes.includes(l.code)) pt.codes.push(l.code);
      if (l.code && codeDisc[l.code] && !codeSeen.has(l.code)) {
        pt.discount = r2(pt.discount + codeDisc[l.code]);
        codeSeen.add(l.code);
      }
    }
    // Shares of the bill: each manufacturer's part, plus miscellaneous charges, which belong to nobody.
    const list = [...parts.values()],
      weights = [...list.map((pt) => Math.max(0, r2(pt.billed - pt.discount))), m.misc],
      netSplit = splitWhole(b.net, weights),
      paySplits = b.payments.map((pm) => ({
        pm,
        split: splitWhole(Math.abs(pm.amount), weights).map((v) => (pm.amount < 0 ? -v : v)),
      }));
    list.forEach((pt, i) => {
      const g = pt.g,
        paid = paySplits.reduce((a, x) => a + x.split[i], 0),
        share = netSplit[i];
      g.sales.push({
        bill: b,
        billed: pt.billed,
        discount: pt.discount,
        pairs: pt.pairs,
        codes: pt.codes,
        share,
        paid,
        due: Math.max(0, share - paid),
      });
      g.entries.push({
        date: b.date,
        kind: 'sale',
        bill: b,
        billed: pt.billed,
        discount: pt.discount,
        pairs: pt.pairs,
        codes: pt.codes,
        share,
      });
      paySplits.forEach(
        (x) =>
          x.split[i] &&
          g.entries.push({ date: x.pm.date, kind: 'payment', bill: b, amount: x.split[i], mode: x.pm.mode }),
      );
      g.billed = r2(g.billed + pt.billed);
      g.discount = r2(g.discount + pt.discount);
      g.share += share;
      g.paid += paid;
      g.pairsSold += pt.pairs;
    });
  }

  for (const i of liveItems()) {
    const g = groups.get(groupKey(i));
    if (g) g.stock += i.total;
  }
  totals.earned = r2(totals.sold - totals.discount);
  const order = { purchase: 0, sale: 1, bill: 1, payment: 2 };
  const byDate = (a, b) =>
    a.date.localeCompare(b.date) ||
    order[a.kind] - order[b.kind] ||
    (a.bill?.billSeq || 0) - (b.bill?.billSeq || 0);
  const sorted = [...groups.values()].sort(
    (a, b) =>
      (a.key === 'none') - (b.key === 'none') ||
      (a.name || '~').localeCompare(b.name || '~', 'en') ||
      String(a.code).localeCompare(String(b.code), 'en', { numeric: true }),
  );
  sorted.forEach((g) => {
    g.due = Math.max(0, g.share - g.paid);
    g.purchases.sort((a, b) => b.date.localeCompare(a.date));
    g.sales.sort(
      (a, b) => b.bill.date.localeCompare(a.bill.date) || (b.bill.billSeq || 0) - (a.bill.billSeq || 0),
    );
    g.entries.sort(byDate);
    let bal = 0;
    g.entries.forEach((e) => {
      if (e.kind === 'sale') bal += e.share;
      if (e.kind === 'payment') bal -= e.amount;
      e.balance = bal;
    });
  });
  const clientList = [...clients.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  clientList.forEach((c) => {
    c.entries.sort(byDate);
    let bal = 0;
    c.entries.forEach((e) => {
      bal = r2(bal + (e.kind === 'bill' ? e.amount : -e.amount));
      e.balance = bal;
    });
  });
  return {
    groups: sorted,
    clients: clientList,
    days,
    totals,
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

export const findClients = (L, q) => {
  const k = String(q || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!k) return L.clients;
  return L.clients.filter(
    (c) =>
      c.name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .includes(k) || c.phone.replace(/\D/g, '').includes(k),
  );
};
