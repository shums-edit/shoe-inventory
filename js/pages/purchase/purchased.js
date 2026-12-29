// Purchased tab: every purchase, numbered #1 (oldest entered) upwards. Newest first or Oldest first.
// A purchase can hold several articles from one manufacturer. Each purchase is one closed row; tap to open
// its articles (Edit for admins, Delete one article), payments (Delete payment for admins) and Delete whole purchase.
// The number counts the purchases that exist now, so it shifts when one is deleted.

import { C } from '../../core/database.js';
import { $, $$, dateTime, esc, pairs, r2, rs, shoe, sizeText } from '../../core/helpers.js';
import { S, isAdmin } from '../../core/state.js';
import { busy, friendly, toast } from '../../components/messages.js';
import { binPurchase, binPurchases } from '../../data/bin-actions.js';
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

const dueTag = (due) =>
  due ? `<span class="pill low num">Due ${rs(due)}</span>` : '<span class="pill good">Paid</span>';

// Articles saved together are one purchase. Older purchases (before several articles could be
// added at once) are one article each.
export function groupEntries(list) {
  const m = new Map();
  for (const p of list) {
    const k = p.entry || p.id;
    if (!m.has(k)) m.set(k, { key: k, items: [], first: p });
    m.get(k).items.push(p);
  }
  return [...m.values()].map((e) => {
    const pays = e.items.map(payOf),
      merged = new Map();
    e.items.forEach((p, i) =>
      pays[i].payments.forEach((x, j) => {
        const k = x.pid || p.id + '#' + j;
        if (!merged.has(k)) merged.set(k, { ...x, amount: 0 });
        merged.get(k).amount = r2(merged.get(k).amount + x.amount);
      }),
    );
    return {
      ...e,
      amount: r2(e.items.reduce((a, p) => a + p.amount, 0)),
      paid: r2(pays.reduce((a, x) => a + x.paid, 0)),
      due: r2(pays.reduce((a, x) => a + x.due, 0)),
      qty: e.items.reduce((a, p) => a + p.qty, 0),
      payments: [...merged.values()].sort(
        (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (a.at || 0) - (b.at || 0),
      ),
    };
  });
}

function article(p, many) {
  return `<div class="li art"><b>${esc(shoe(p))}</b><span class="num right">+${pairs(p.qty)}</span>
    <span class="small muted">Sizes ${esc(sizeText(p.sizes))}</span><span class="small num right">${rs(p.price)} each · ${rs(p.amount)}${p.sellPrice ? `<br>Sell ${rs(p.sellPrice)}` : ''}</span>
    <div class="row full">${isAdmin() ? `<button class="btn sm" data-edit="${p.id}">Edit</button>` : ''}<button class="btn sm danger" data-del="${p.id}">Delete${many ? ' article' : ''}</button></div></div>`;
}

function row(e, n) {
  const p = e.first,
    many = e.items.length > 1;
  return `<details class="acc" data-key="${esc(e.key)}" ${e.key === openId ? 'open' : ''}><summary><b><span class="sn-tag">#${n}</span>${many ? `${esc(groupLabel(p))} · ${e.items.length} articles` : esc(shoe(p))}</b><span class="num">+${pairs(e.qty)}</span>
    <span class="small muted">${dateTime(p.date, p.createdAt)}${!many && (p.mfrCode || p.manufacturer) ? ` · ${esc(groupLabel(p))}` : ''}${p.billNo ? ` · Bill ${esc(p.billNo)}` : ''}</span><span>${dueTag(e.due)}</span></summary>
    <div class="acc-body">
    <div class="sum" style="margin-bottom:10px"><span>Manufacturer</span><b class="right">${esc(groupLabel(p))}</b>${p.billNo ? `<span>Bill no.</span><b class="right">${esc(p.billNo)}</b>` : ''}${p.note ? `<span>Note</span><span class="right">${esc(p.note)}</span>` : ''}<span>Bill amount</span><b class="right num">${rs(e.amount)}</b><span>Paid</span><b class="right num">${rs(e.paid)}</b><span>Due</span><b class="right num">${rs(e.due)}</b></div>
    <div class="arts">${e.items.map((x) => article(x, many)).join('')}</div>${
      e.payments.length
        ? `<div class="small pay-list" style="margin-top:10px"><b>Payments</b>${e.payments
            .map(
              (x) =>
                `<div class="pay-item"><span class="muted">${rs(x.amount)} on ${dateTime(x.date, x.at)} (${esc(x.mode)})</span>${isAdmin() && x.pid ? `<button class="btn sm danger" data-dpay="${esc(x.pid)}">Delete payment</button>` : ''}</div>`,
            )
            .join('')}</div>`
        : ''
    }
    <p class="small muted" style="margin-top:8px">Entered ${dateTime(p.date, p.createdAt)}, by ${esc(p.byName)}</p>${many ? `<button class="btn sm danger" data-delall="${esc(e.key)}" style="margin-top:8px">Delete whole purchase</button>` : ''}</div></details>`;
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
    // entries are oldest first: position + 1 is the serial number.
    const entries = groupEntries(all),
      numbered = entries.map((e, i) => ({ e, n: i + 1 })),
      list = order === 'new' ? numbered.reverse() : numbered,
      page = list.slice(0, shown);
    l.innerHTML = `<p class="small muted" style="margin-bottom:8px">${entries.length} ${entries.length === 1 ? 'purchase' : 'purchases'}. Tap one to see its details.</p><div class="acc-list">${page
      .map(({ e, n }) => row(e, n))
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
    $$('[data-delall]', l).forEach(
      (b) =>
        (b.onclick = async () => {
          const e = entries.find((x) => x.key === b.dataset.delall);
          if (
            await confirmDlg(
              'Delete the whole purchase?',
              `All ${e.items.length} articles (${pairs(e.qty)}) of this purchase from ${esc(groupLabel(e.first))} will be taken out of the inventory.${e.payments.length ? ` The ${rs(e.paid)} paid to the manufacturer on it goes with it.` : ''} They move to the recycle bin, where an admin can restore them.`,
              'Delete whole purchase',
              true,
            )
          )
            busy(b, async () => {
              await binPurchases(e.items.map((p) => p.id));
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
