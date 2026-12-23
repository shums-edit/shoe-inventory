// Changing the discount on a saved bill (admin only). The bill total and balance due update by themselves.

import { r2, rs, stop } from '../core/helpers.js';
import { D, log, tx } from '../core/database.js';
import { balance, billMath } from './bill-actions.js';

export async function changeDiscount(id, discount, note) {
  await tx(async (t) => {
    const ref = D('sales', id),
      b = (await t.get(ref)).data();
    if (b.status === 'cancelled') stop('This bill is cancelled, so its discount cannot be changed.');
    const m = billMath(b.lines, b.gst, 0);
    if (discount > m.sub) stop(`The discount can't be more than the shoes total of ${rs(m.sub)}.`);
    const n = billMath(b.lines, b.gst, discount),
      bal = balance(n.net, b.paid),
      old = b.discount || 0;
    t.update(ref, { discount: r2(discount), discountNote: note, net: n.net, ...bal });
    log(
      t,
      'Discount',
      `Bill ${b.billNo} (${b.client.name}): discount ${rs(old)}${b.discountNote ? ' (' + b.discountNote + ')' : ''} → ${rs(discount)}${note ? ' (' + note + ')' : ''}. Bill total ${rs(b.net)} → ${rs(n.net)}.` +
        (bal.refund ? ` To refund ${rs(bal.refund)}.` : ` Still due ${rs(bal.due)}.`),
    );
  });
}
