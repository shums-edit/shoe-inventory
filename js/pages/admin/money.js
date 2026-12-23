// Money tab: invested, sold, received, due.

import { getAggregateFromServer, sum } from '../../../firebase/firebase.js';
import { C } from '../../core/database.js';
import { S } from '../../core/state.js';
import { $, esc, nf, r2, rs } from '../../core/helpers.js';
import { friendly } from '../../components/messages.js';

export async function moneyView(b) {
  b.innerHTML = '<div class="empty">Adding everything up…</div>';
  try {
    // One total per request: adding several totals in one request needs an extra Firebase index.
    const total = async (name, field) =>
      (await getAggregateFromServer(C(name), { v: sum(field) })).data().v || 0;
    const [a, net, paid, due, refund] = await Promise.all([
      total('purchases', 'amount'),
      total('sales', 'net'),
      total('sales', 'paid'),
      total('sales', 'due'),
      total('sales', 'refund'),
    ]);
    const p = { data: () => ({ a }) },
      s = { data: () => ({ net, paid, due, refund }) };
    if (!b.isConnected) return;
    const P = p.data(),
      T = s.data(),
      st = (k) => S.items.reduce((a, i) => a + i[k], 0),
      box = (t, v, n) =>
        `<div class="stat"><span>${t}</span><strong class="num">${v}</strong><span class="small muted">${n}</span></div>`;
    b.innerHTML = `<div class="stats">${box('Total invested', rs(r2(P.a || 0)), 'All purchases, including unsold shoes')}${box('Total sold', rs(r2(T.net || 0)), 'All bills, after returns and cancellations')}</div><div class="stats">${box('Received', rs(r2(T.paid || 0)), 'Money that has come in')}${box('Still due', rs(r2(T.due || 0)), 'Clients have yet to pay')}${T.refund > 0 ? box('To refund', rs(r2(T.refund)), 'Owed back to clients') : ''}</div>
      <div class="stats">${box('Purchased', nf.format(st('purchased')), 'pairs')}${box('Sold', nf.format(st('sold')), 'pairs')}${box('In stock', nf.format(st('total')), 'pairs')}</div><button class="btn" id="again">Refresh</button>`;
    $('#again').onclick = () => moneyView(b);
  } catch (e) {
    b.innerHTML = `<div class="empty"><p>${esc(friendly(e))}</p></div>`;
  }
}
