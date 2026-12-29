// Ledger figures: everything worked out from purchases and bills.
// Manufacturers: what was bought, paid and due, bill by bill. Clients: their bills, paid and due.

import { getDocs } from '../../firebase/firebase.js';
import { C } from '../core/database.js';
import { r2, total } from '../core/helpers.js';
import { groupKey, groupLabel } from '../core/manufacturer.js';
import { mfrGroups } from './mfr-pay.js';
import { billTotals, lineAmount, lineDiscount } from './bill-actions.js';

export async function loadLedger() {
  const [ps, ss] = await Promise.all([getDocs(C('purchases')), getDocs(C('sales'))]);
  const purchases = ps.docs.map((d) => ({ id: d.id, ...d.data() })),
    sales = ss.docs.map((d) => ({ id: d.id, ...d.data() }));
  return buildLedger(purchases, sales);
}

// Everything the Ledger shows:
//   totals and days: the stats at the top and their calendars,
//   groups: what was bought from each manufacturer, bill by bill, with paid and due,
//   clients: each client's bills with paid and due,
//   sold: every sold item, with its manufacturer, for the manufacturer filter in Clients.
export function buildLedger(purchases, sales) {
  const days = new Map(),
    clients = new Map(),
    sold = [],
    soldGroups = new Map();
  const day = (d) => {
    if (!days.has(d))
      days.set(d, { invested: 0, sold: 0, discount: 0, purchases: [], sales: [], discounts: [] });
    return days.get(d);
  };
  const totals = { invested: 0, sold: 0, discount: 0, earned: 0, codeDiscount: 0, allDiscount: 0, misc: 0 };

  for (const p of purchases) {
    totals.invested = r2(totals.invested + p.amount);
    const dd = day(p.date);
    dd.invested = r2(dd.invested + p.amount);
    dd.purchases.push(p);
  }

  for (const b of sales) {
    // ---- client: one row per bill ----
    const ck = b.clientKey || b.client.name.toLowerCase();
    if (!clients.has(ck)) clients.set(ck, { key: ck, name: b.client.name, phone: '', bills: [] });
    const cl = clients.get(ck),
      cancelled = b.status === 'cancelled',
      m = billTotals(b);
    if (b.client.phone) cl.phone = b.client.phone;
    cl.bills.push({
      bill: b,
      date: b.date,
      billNo: b.billNo,
      cancelled,
      amount: cancelled ? 0 : b.net,
      paid: b.paid,
      due: cancelled ? 0 : b.due,
      refund: b.refund || 0,
      discount: cancelled ? 0 : m.disc,
    });
    if (cancelled) continue;

    // ---- overall totals and calendar ----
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

    // ---- each item sold, with its manufacturer: value after the per-pair discount ----
    for (const l of b.lines) {
      const pr = l.qty - total(l.ret);
      if (!pr) continue;
      const gk = groupKey(l);
      if (!soldGroups.has(gk)) soldGroups.set(gk, groupLabel(l));
      sold.push({
        gk,
        label: groupLabel(l),
        bill: b,
        date: b.date,
        clientKey: ck,
        line: l,
        pairs: pr,
        amount: r2(lineAmount(l) - lineDiscount(l)),
      });
    }
  }
  totals.earned = r2(totals.sold - totals.discount);

  const groups = mfrGroups(purchases);
  // The manufacturer filter lists everyone who was bought from or sold.
  const mfrOptions = new Map(groups.map((g) => [g.key, g.label]));
  soldGroups.forEach((label, k) => !mfrOptions.has(k) && mfrOptions.set(k, label));
  const clientList = [...clients.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  clientList.forEach((c) =>
    c.bills.sort((a, b) => a.date.localeCompare(b.date) || (a.bill.billSeq || 0) - (b.bill.billSeq || 0)),
  );
  return {
    groups,
    clients: clientList,
    sold,
    mfrOptions: [...mfrOptions].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })),
    days,
    totals,
    purchases,
    sales: sales.filter((b) => b.status !== 'cancelled'),
  };
}

// ---- date range: from and to are 'YYYY-MM-DD' or '' (no limit) ----
export const inRange = (date, from, to) => (!from || date >= from) && (!to || date <= to);

const sumUp = (rows) =>
  rows.reduce(
    (a, x) => ({
      amount: r2(a.amount + x.amount),
      paid: r2(a.paid + x.paid),
      due: r2(a.due + x.due),
      refund: r2(a.refund + (x.refund || 0)),
    }),
    { amount: 0, paid: 0, due: 0, refund: 0 },
  );

// Manufacturers with their bills inside the dates, and the totals of those bills.
export const groupsIn = (L, from, to) =>
  L.groups
    .map((g) => {
      const bills = g.bills.filter((b) => inRange(b.date, from, to));
      return { ...g, bills, payments: g.payments.filter((x) => inRange(x.date, from, to)), ...sumUp(bills) };
    })
    .filter((g) => g.bills.length);

// Clients with their bills inside the dates, and the totals of those bills.
export const clientsIn = (L, from, to) =>
  L.clients
    .map((c) => {
      const bills = c.bills.filter((b) => inRange(b.date, from, to));
      return { ...c, bills, ...sumUp(bills) };
    })
    .filter((c) => c.bills.length);

// For one manufacturer: which clients got its shoes, and for how much, inside the dates.
export function soldTo(L, gk, from, to) {
  const m = new Map();
  for (const x of L.sold) {
    if (x.gk !== gk || !inRange(x.date, from, to)) continue;
    if (!m.has(x.clientKey)) {
      const c = L.clients.find((c) => c.key === x.clientKey);
      m.set(x.clientKey, { key: x.clientKey, name: c.name, phone: c.phone, items: [], amount: 0, pairs: 0, bills: new Set() });
    }
    const c = m.get(x.clientKey);
    c.items.push(x);
    c.amount = r2(c.amount + x.amount);
    c.pairs += x.pairs;
    c.bills.add(x.bill.id);
  }
  return [...m.values()]
    .map((c) => ({
      ...c,
      bills: c.bills.size,
      items: c.items.sort((a, b) => a.date.localeCompare(b.date) || (a.bill.billSeq || 0) - (b.bill.billSeq || 0)),
    }))
    .sort((a, b) => b.amount - a.amount);
}

export const findGroups = (list, q) => {
  const k = String(q || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!k) return list;
  return list.filter(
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

export const findClients = (list, q) => {
  const k = String(q || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!k) return list;
  return list.filter(
    (c) =>
      c.name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .includes(k) || c.phone.replace(/\D/g, '').includes(k),
  );
};
