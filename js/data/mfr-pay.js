// Money owed to manufacturers: each purchase keeps its own paid and due.
// Purchases with the same manufacturer's bill no. are shown together as one bill.
// A payment to a manufacturer clears the oldest purchases first.

import { getDocs, query, where } from '../../firebase/firebase.js';
import { C, D, log, tx } from '../core/database.js';
import { key, r2, rs, showDate, stop } from '../core/helpers.js';
import { S } from '../core/state.js';
import { groupKey, groupLabel, groupName, mfrCodeOf } from '../core/manufacturer.js';

const ms = (x) => (x?.toMillis ? x.toMillis() : x?.seconds ? x.seconds * 1000 : 0);

// When a document was entered, in milliseconds. One still being saved counts as the newest.
export const enteredAt = (d) => (d.createdAt ? ms(d.createdAt) || Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER);

// Purchases saved before payments existed have no paid or due: they count as fully paid.
export const payOf = (p) =>
  typeof p.due === 'number'
    ? { paid: p.paid || 0, due: p.due, payments: p.payments || [] }
    : { paid: p.amount, due: 0, payments: [] };

// Oldest first: purchase date, then the time it was entered.
export const oldestFirst = (a, b) =>
  String(a.date || '').localeCompare(String(b.date || '')) || ms(a.createdAt) - ms(b.createdAt) || String(a.id).localeCompare(String(b.id));

// How a payment is shared over purchases (already sorted oldest first).
export function allocate(list, amount) {
  let left = r2(amount);
  const out = [];
  for (const p of list) {
    const due = payOf(p).due;
    if (left <= 0) break;
    if (due <= 0) continue;
    const part = r2(Math.min(left, due));
    out.push({ p, part, dueAfter: r2(due - part) });
    left = r2(left - part);
  }
  return out;
}

// One bill = the same manufacturer's bill no., or else the articles saved together in one purchase.
const billKey = (p) => (key(p.billNo) ? 'b:' + key(p.billNo) : p.entry ? 'e:' + p.entry : 'p:' + p.id);

// Purchases → manufacturers → bills. Each bill: date, bill no., amount, paid, due, payments, purchases.
export function mfrGroups(purchases) {
  const groups = new Map();
  for (const p of [...purchases].sort(oldestFirst)) {
    const gk = groupKey(p);
    if (!groups.has(gk))
      groups.set(gk, {
        key: gk,
        label: groupLabel(p),
        name: groupName(p),
        code: p.mfrCode || mfrCodeOf(p.code),
        bills: new Map(),
        amount: 0,
        paid: 0,
        due: 0,
        pairs: 0,
      });
    const g = groups.get(gk),
      bk = billKey(p),
      pay = payOf(p);
    if (!g.bills.has(bk))
      g.bills.set(bk, {
        key: gk + '|' + bk,
        billNo: p.billNo || '',
        date: p.date || '',
        at: p.createdAt || null,
        purchases: [],
        payments: [],
        amount: 0,
        paid: 0,
        due: 0,
        pairs: 0,
      });
    const b = g.bills.get(bk);
    b.purchases.push(p);
    if (p.date && p.date < b.date) {
      b.date = p.date;
      b.at = p.createdAt || null;
    }
    b.amount = r2(b.amount + (+p.amount || 0));
    b.paid = r2(b.paid + pay.paid);
    b.due = r2(b.due + pay.due);
    b.pairs += +p.qty || 0;
    pay.payments.forEach((x) => b.payments.push({ ...x, purchase: p }));
    g.amount = r2(g.amount + (+p.amount || 0));
    g.paid = r2(g.paid + pay.paid);
    g.due = r2(g.due + pay.due);
    g.pairs += +p.qty || 0;
  }
  return [...groups.values()]
    .map((g) => {
      const bills = [...g.bills.values()].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      // Every payment to this manufacturer once, with its full amount and the bills it covered.
      const pays = new Map();
      bills.forEach((b) =>
        b.payments.forEach((x, i) => {
          const k = x.pid || b.key + '#' + i;
          if (!pays.has(k))
            pays.set(k, { pid: x.pid || '', amount: 0, mode: x.mode, date: x.date, at: x.at || 0, byName: x.byName || '', bills: new Map() });
          const y = pays.get(k);
          y.amount = r2(y.amount + x.amount);
          y.bills.set(b.key, { bill: b, amount: r2((y.bills.get(b.key)?.amount || 0) + x.amount) });
        }),
      );
      // One payment split over several items of the same bill shows as one line.
      bills.forEach((b) => (b.payments = mergePayments(b.payments)));
      const payments = [...pays.values()]
        .map((y) => ({ ...y, bills: [...y.bills.values()] }))
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || a.at - b.at);
      return { ...g, bills, payments };
    })
    .sort(
      (a, b) =>
        (a.key === 'none') - (b.key === 'none') ||
        (a.name || '~').localeCompare(b.name || '~', 'en') ||
        String(a.code).localeCompare(String(b.code), 'en', { numeric: true }),
    );
}

function mergePayments(list) {
  const m = new Map();
  list.forEach((x, i) => {
    const k = x.pid || 'x' + i;
    if (m.has(k)) m.get(k).amount = r2(m.get(k).amount + x.amount);
    else m.set(k, { amount: x.amount, mode: x.mode, date: x.date, at: x.at || 0, byName: x.byName || '', pid: x.pid || '' });
  });
  return [...m.values()].sort(
    (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (a.at || 0) - (b.at || 0),
  );
}

// The bill words used in History: "D-245" or the item when there is no bill no.
const billWord = (p) => (p.billNo ? 'bill ' + p.billNo : `${p.code || p.brand || ''} ${p.colour} (${p.date})`.trim());

// Pay a manufacturer: the oldest purchases are cleared first. Staff, admins and the owner can do this.
export async function payManufacturer(gk, amount, mode, date) {
  amount = r2(amount);
  if (!(amount > 0)) stop('Enter the amount.');
  const s = await getDocs(query(C('purchases'), where('due', '>', 0))),
    ids = s.docs.filter((d) => groupKey(d.data()) === gk).map((d) => d.id);
  if (!ids.length) stop('Nothing is due to this manufacturer.');
  const at = Date.now(),
    pid = at.toString(36) + Math.random().toString(36).slice(2, 7);
  let result;
  await tx(async (t) => {
    const docs = await Promise.all(ids.map((id) => t.get(D('purchases', id))));
    const list = docs
      .filter((d) => d.exists() && d.data().due > 0)
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort(oldestFirst);
    const dueAll = r2(list.reduce((a, p) => a + p.due, 0));
    if (!list.length) stop('Nothing is due to this manufacturer.');
    if (amount > dueAll) stop(`The amount can't be more than ${rs(dueAll)}, the total due.`);
    const parts = allocate(list, amount);
    for (const { p, part, dueAfter } of parts)
      t.update(D('purchases', p.id), {
        payments: [...(p.payments || []), { amount: part, mode, date, at, byName: S.me.name, pid }],
        paid: r2(p.paid + part),
        due: dueAfter,
      });
    const left = r2(dueAll - amount);
    log(
      t,
      'Payment',
      `Paid ${rs(amount)} to ${groupLabel(list[0])} (${mode}). ${parts
        .map((x) => `${rs(x.part)} on ${billWord(x.p)}${x.dueAfter ? `, ${rs(x.dueAfter)} still due` : ', cleared'}`)
        .join('; ')}. Total due now ${rs(left)}`,
    );
    result = { parts, left };
  });
  return result;
}

// Purchases that hold parts of one payment (a payment can be spread over several bills).
export async function paymentParts(pid) {
  const s = await getDocs(query(C('purchases'), where('paid', '>', 0)));
  return s.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((p) => (p.payments || []).some((x) => x.pid === pid))
    .map((p) => ({
      p,
      amount: r2(p.payments.filter((x) => x.pid === pid).reduce((a, x) => a + x.amount, 0)),
    }))
    .sort((a, b) => oldestFirst(a.p, b.p));
}

// Admins only: delete a payment to a manufacturer typed by mistake. Every bill it cleared is due again.
export async function deleteMfrPayment(pid) {
  const parts = await paymentParts(pid);
  if (!parts.length) stop('This payment was already deleted.');
  await tx(async (t) => {
    const docs = await Promise.all(parts.map((x) => t.get(D('purchases', x.p.id))));
    const list = docs
      .filter((d) => d.exists())
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => (p.payments || []).some((x) => x.pid === pid));
    if (!list.length) stop('This payment was already deleted.');
    let total = 0,
      first = null;
    const out = [];
    for (const p of list) {
      const mine = p.payments.filter((x) => x.pid === pid),
        back = r2(mine.reduce((a, x) => a + x.amount, 0)),
        paid = r2(p.paid - back);
      first = first || mine[0];
      total = r2(total + back);
      t.update(D('purchases', p.id), {
        payments: p.payments.filter((x) => x.pid !== pid),
        paid,
        due: r2(p.amount - paid),
      });
      out.push(`${rs(back)} on ${billWord(p)}`);
    }
    log(
      t,
      'Payment deleted',
      `Deleted payment of ${rs(total)} to ${groupLabel(list[0])} (${first.mode}, ${showDate(first.date)}). Due again: ${out.join('; ')}`,
    );
  });
}
