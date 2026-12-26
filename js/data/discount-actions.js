// Changing the per-pair discounts on a saved bill (admin only). The bill total and balance due update by themselves.

import { r2, rs, shoe, stop } from '../core/helpers.js';
import { D, log, tx } from '../core/database.js';
import { balance, billTotals } from './bill-actions.js';

// dpps: discount per pair for each item of the bill, in the same order as the bill's items.
export async function changeDiscount(id, dpps) {
  await tx(async (t) => {
    const ref = D('sales', id),
      b = (await t.get(ref)).data();
    if (b.status === 'cancelled') stop('This bill is cancelled, so its discount cannot be changed.');
    const lines = b.lines.map((l, i) => {
      const dpp = r2(+dpps[i] || 0);
      if (dpp > l.rate) stop(`${shoe(l)}: discount per pair can't be more than its rate of ${rs(l.rate)}.`);
      return { ...l, dpp };
    });
    const n = billTotals(b, lines),
      bal = balance(n.net, b.paid),
      changed = lines.filter((l, i) => (+b.lines[i].dpp || 0) !== l.dpp);
    if (!changed.length) stop('Nothing was changed.');
    t.update(ref, { lines, discount: n.disc, net: n.net, ...bal });
    log(
      t,
      'Discount',
      `Bill ${b.billNo} (${b.client.name}): ` +
        changed
          .map(
            (l) => `${shoe(l)} discount per pair ${rs(+b.lines[lines.indexOf(l)].dpp || 0)} → ${rs(l.dpp)}`,
          )
          .join('; ') +
        `. Bill total ${rs(b.net)} → ${rs(n.net)}.` +
        (bal.refund ? ` To refund ${rs(bal.refund)}.` : ` Still due ${rs(bal.due)}.`),
    );
  });
}
