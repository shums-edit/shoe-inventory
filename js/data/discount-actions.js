// Changing the discounts on a saved bill (admin only). The bill total and balance due update by themselves.

import { rs, stop } from '../core/helpers.js';
import { D, log, tx } from '../core/database.js';
import { balance, billMath, codeAmounts, discOf, discText, miscOf } from './bill-actions.js';

export async function changeDiscount(id, list) {
  await tx(async (t) => {
    const ref = D('sales', id),
      b = (await t.get(ref)).data();
    if (b.status === 'cancelled') stop('This bill is cancelled, so its discount cannot be changed.');
    const byCode = codeAmounts(b.lines),
      sub = billMath(b.lines, b.gst).sub;
    for (const d of list)
      if (d.target !== 'all' && d.amount > (byCode[d.target] || 0))
        stop(`The discount on ${d.target} can't be more than ${rs(byCode[d.target] || 0)}.`);
    const n = billMath(b.lines, b.gst, list, miscOf(b).amount);
    if (list.reduce((a, d) => a + d.amount, 0) > sub)
      stop(`Discounts can't be more than the shoes total of ${rs(sub)}.`);
    const bal = balance(n.net, b.paid),
      old = discOf(b);
    t.update(ref, {
      discounts: n.applied,
      discount: n.disc,
      discountNote: n.applied
        .map((d) => d.note)
        .filter(Boolean)
        .join('; '),
      net: n.net,
      ...bal,
    });
    log(
      t,
      'Discount',
      `Bill ${b.billNo} (${b.client.name}): discount was ${old.length ? discText(old) : 'none'}, now ${n.applied.length ? discText(n.applied) : 'none'}. Bill total ${rs(b.net)} → ${rs(n.net)}.` +
        (bal.refund ? ` To refund ${rs(bal.refund)}.` : ` Still due ${rs(bal.due)}.`),
    );
  });
}
