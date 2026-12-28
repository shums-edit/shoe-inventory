// Purchased tab: every purchase, numbered #1 (oldest entered) upwards. Newest first or Oldest first.
// Each purchase is one closed row; tap to open its sizes, prices, bill no., payments, Edit (admin) and Delete.
// The number counts the purchases that exist now, so it shifts when one is deleted.

import { C } from '../../core/database.js';
import { $, $$, dateTime, esc, pairs, rs, shoe, sizeText } from '../../core/helpers.js';
import { S, isAdmin } from '../../core/state.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { binPurchase } from '../../data/bin-actions.js';
import { onSnapshot } from '../../../firebase/firebase.js';
import { editPurchaseDlg } from './edit-purchase.js';
import { confirmDlg } from '../../components/dialog.js';
import { groupLabel } from '../../core/manufacturer.js';
import { enteredAt, payOf } from '../../data/mfr-pay.js';
import { wireAccordion } from '../../components/accordion.js';
import { deleteMfrPaymentDlg } from './delete-mfr-payment.js';

const STEP = 30;
let order = 'new',
  openId = '';

const dueTag = (pay) =>
  pay.due ? `<span class="pill low num">Due ${rs(pay.due)}</span>` : '<span class="pill good">Paid</span>';

function row(p, n) {
  const pay = payOf(p);
  return `<details class="acc" data-key="${p.id}" ${p.id === openId ? 'open' : ''}><summary><b><span class="sn-tag">#${n}</span>${esc(shoe(p))}</b><span class="num">+${pairs(p.qty)}</span>
    <span class="small muted">${dateTime(p.date, p.createdAt)}${p.mfrCode || p.manufacturer ? ` · ${esc(groupLabel(p))}` : ''}</span><span>${dueTag(pay)}</span></summary>
    <div class="acc-body li"><span class="small muted">Sizes ${esc(sizeText(p.sizes))}${p.billNo ? `<br>Bill no. ${esc(p.billNo)}` : ''}</span><span class="small num right">${rs(p.price)} each<br>${rs(p.amount)}${p.sellPrice ? `<br>Sell ${rs(p.sellPrice)}` : ''}</span>
    <span class="small full pay-line"><span>Bill amount <b class="num">${rs(p.amount)}</b></span><span>Paid <b class="num">${rs(pay.paid)}</b></span>${dueTag(pay)}</span>${
      pay.payments.length
        ? `<div class="small full pay-list"><span class="muted">Payments:</span>${pay.payments
            .map(
              (x) =>
                `<div class="pay-item"><span class="muted">${rs(x.amount)} on ${dateTime(x.date, x.at)} (${esc(x.mode)})</span>${isAdmin() && x.pid ? `<button class="btn sm danger" data-dpay="${esc(x.pid)}">Delete payment</button>` : ''}</div>`,
            )
            .join('')}</div>`
        : ''
    }
    <span class="small muted full">Entered ${dateTime(p.date, p.createdAt)}, by ${esc(p.byName)}${p.note ? ' · ' + esc(p.note) : ''}</span><div class="row full">${isAdmin() ? `<button class="btn sm" data-edit="${p.id}">Edit</button>` : ''}<button class="btn sm danger" data-del="${p.id}">Delete</button></div></div></details>`;
}

export function purchasedList(box) {
  box.innerHTML = `<div class="sort-row"><span class="small muted">Show</span><button class="btn sm" data-order="new">Newest first</button><button class="btn sm" data-order="old">Oldest first</button></div><div id="buyList"><div class="empty">Loading…</div></div>`;
  let all = [],
    shown = STEP;
  const draw = () => {
    const l = $('#buyList');
    if (!l) return;
    $$('[data-order]', box).forEach((b) => b.setAttribute('aria-pressed', b.dataset.order === order));
    if (!all.length) {
      l.innerHTML = '<div class="empty"><p>No purchases yet.</p></div>';
      return;
    }
    // all is oldest first: its position + 1 is the serial number.
    const numbered = all.map((p, i) => ({ p, n: i + 1 })),
      list = order === 'new' ? numbered.reverse() : numbered,
      page = list.slice(0, shown);
    l.innerHTML = `<p class="small muted" style="margin-bottom:8px">${all.length} ${all.length === 1 ? 'purchase' : 'purchases'}. Tap one to see its details.</p><div class="acc-list">${page
      .map(({ p, n }) => row(p, n))
      .join('')}</div>${list.length > shown ? `<button class="btn wide" id="more" style="margin-top:10px">Show more purchases</button>` : ''}`;
    wireAccordion(l, (k) => (openId = k));
    const get = (id) => all.find((p) => p.id === id);
    $$('[data-edit]', l).forEach((b) => (b.onclick = () => editPurchaseDlg(get(b.dataset.edit))));
    $$('[data-dpay]', l).forEach((b) => (b.onclick = () => deleteMfrPaymentDlg(b.dataset.dpay, b)));
    $$('[data-del]', l).forEach(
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
    const mb = $('#more', l);
    if (mb)
      mb.onclick = () => {
        shown += STEP;
        draw();
      };
  };
  $$('[data-order]', box).forEach(
    (b) =>
      (b.onclick = () => {
        order = b.dataset.order;
        shown = STEP;
        draw();
      }),
  );
  S.viewSubs.push(
    onSnapshot(
      C('purchases'),
      (s) => {
        all = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => enteredAt(a) - enteredAt(b) || a.id.localeCompare(b.id));
        draw();
      },
      (e) => toast(friendly(e), true),
    ),
  );
}
