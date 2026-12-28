// Purchased tab: every purchase with its bill no., amount, paid and due. Edit (admin) and Delete.

import { C } from '../../core/database.js';
import { $, $$, esc, pairs, rs, shoe, showDate, sizeText } from '../../core/helpers.js';
import { S, isAdmin } from '../../core/state.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { binPurchase } from '../../data/bin-actions.js';
import { limit, onSnapshot, orderBy, query } from '../../../firebase/firebase.js';
import { editPurchaseDlg } from './edit-purchase.js';
import { confirmDlg } from '../../components/dialog.js';
import { groupLabel } from '../../core/manufacturer.js';
import { payOf } from '../../data/mfr-pay.js';

export function purchasedList(box) {
  box.innerHTML = '<div id="buyList"><div class="empty">Loading…</div></div>';
  let n = 30,
    off;
  const load = () => {
    off?.();
    off = onSnapshot(
      query(C('purchases'), orderBy('createdAt', 'desc'), limit(n)),
      (s) => {
        const box = $('#buyList');
        if (!box) return;
        box.innerHTML = s.empty
          ? '<div class="empty"><p>No purchases yet.</p></div>'
          : `<div class="list-rows">${s.docs
              .map((d) => {
                const p = d.data();
                const pay = payOf(p);
                return `<div class="li"><b>${esc(shoe(p))}</b><span class="side num">+${pairs(p.qty)}</span>
      <span class="small muted">Sizes ${esc(sizeText(p.sizes))}${p.mfrCode || p.manufacturer ? `<br>${esc(groupLabel(p))}` : ''}${p.billNo ? `<br>Bill no. ${esc(p.billNo)}` : ''}</span><span class="small num right">${rs(p.price)} each<br>${rs(p.amount)}${p.sellPrice ? `<br>Sell ${rs(p.sellPrice)}` : ''}</span>
      <span class="small full pay-line"><span>Bill amount <b class="num">${rs(p.amount)}</b></span><span>Paid <b class="num">${rs(pay.paid)}</b></span>${pay.due ? `<span class="pill low">Due ${rs(pay.due)}</span>` : '<span class="pill good">Paid</span>'}</span>${
        pay.payments.length
          ? `<span class="small muted full">Payments: ${pay.payments.map((x) => `${rs(x.amount)} on ${showDate(x.date)} (${esc(x.mode)})`).join(', ')}</span>`
          : ''
      }
      <span class="small muted full">${showDate(p.date)}, by ${esc(p.byName)}${p.note ? ' · ' + esc(p.note) : ''}</span><div class="row full">${isAdmin() ? `<button class="btn sm" data-edit="${d.id}">Edit</button>` : ''}<button class="btn sm danger" data-del="${d.id}">Delete</button></div></div>`;
              })
              .join(
                '',
              )}</div>${s.size === n ? '<button class="btn wide" id="more" style="margin-top:10px">Show older purchases</button>' : ''}`;
        const get = (id) => ({ id, ...s.docs.find((d) => d.id === id).data() });
        $$('[data-edit]', box).forEach((b) => (b.onclick = () => editPurchaseDlg(get(b.dataset.edit))));
        $$('[data-del]', box).forEach(
          (b) =>
            (b.onclick = async () => {
              const p = get(b.dataset.del);
              if (
                await confirmDlg(
                  'Delete this purchase?',
                  `${pairs(p.qty)} of ${esc(shoe(p))} will be taken out of the inventory.${payOf(p).payments.length ? ` The ${rs(payOf(p).paid)} paid to the manufacturer on it goes with it.` : ''} The purchase moves to the recycle bin, where an admin can restore it.`,
                  'Delete purchase',
                  true,
                )
              )
                busy(b, async () => {
                  await binPurchase(p.id);
                  toast('Purchase moved to the recycle bin');
                });
            }),
        );
        const mb = $('#more', box);
        if (mb)
          mb.onclick = () => {
            n += 30;
            load();
          };
      },
      (e) => toast(friendly(e), true),
    );
  };
  load();
  S.viewSubs.push(() => off());
}
