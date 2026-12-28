// Sold tab: every bill, numbered #1 (oldest entered) upwards, with the bill no. beside it.
// Newest first or Oldest first, and search. Tap a bill to open it.
// The number counts the bills that exist now, so it shifts when one is deleted; the bill no. never changes.

import { $, $$, clean, esc, key, pairs, rs, showDate } from '../../core/helpers.js';
import { billDlg } from './bill-details.js';
import { onSnapshot } from '../../../firebase/firebase.js';
import { C } from '../../core/database.js';
import { friendly, toast } from '../../components/messages.js';
import { S } from '../../core/state.js';
import { enteredAt } from '../../data/mfr-pay.js';

export const billRow = (id, b, n) =>
  `<button class="li" data-bill="${id}"><b>${n ? `<span class="sn-tag">#${n}</span>` : ''}${esc(b.client.name)}</b><span class="side num">${rs(b.status === 'cancelled' ? b.gross : b.net)}</span><span class="small muted">${esc(b.billNo)} · ${showDate(b.date)} · ${pairs(b.qty)}</span><span class="right">${b.status === 'cancelled' ? '<span class="pill bad">Cancelled</span>' : b.due > 0 ? `<span class="pill low num">Due ${rs(b.due)}</span>` : '<span class="pill good">Paid</span>'}${b.refund > 0 ? ` <span class="pill bad num">Refund ${rs(b.refund)}</span>` : ''}</span></button>`;

export const wireBills = (r) =>
  $$('[data-bill]', r).forEach((x) => (x.onclick = () => billDlg(x.dataset.bill)));

const STEP = 30;
let order = 'new';

export function soldList(box) {
  box.innerHTML = `<input type="search" id="sq" placeholder="Search client name or bill number" aria-label="Search client name or bill number" style="margin-bottom:10px"><div class="sort-row"><span class="small muted">Show</span><button class="btn sm" data-order="new">Newest first</button><button class="btn sm" data-order="old">Oldest first</button></div><div id="sl"><div class="empty">Loading…</div></div>`;
  let all = [],
    shown = STEP;
  const draw = () => {
    const l = $('#sl');
    if (!l) return;
    $$('[data-order]', box).forEach((b) => b.setAttribute('aria-pressed', b.dataset.order === order));
    const v = clean($('#sq').value),
      k = key(v),
      d = v.match(/(\d+)$/);
    // all is oldest first: its position + 1 is the serial number.
    let list = all.map((b, i) => ({ b, n: i + 1 }));
    if (v) list = list.filter(({ b }) => (k && (b.clientKey || key(b.client.name)).startsWith(k)) || (d && b.billSeq === +d[1]));
    if (order === 'new') list.reverse();
    const page = list.slice(0, shown);
    l.innerHTML = page.length
      ? `<div class="list-rows">${page.map(({ b, n }) => billRow(b.id, b, n)).join('')}</div>${list.length > shown ? '<button class="btn wide" id="more" style="margin-top:10px">Show more bills</button>' : ''}`
      : `<div class="empty"><p>${v ? 'No bill found.' : 'No bills yet.'}</p></div>`;
    wireBills(l);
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
  $('#sq').oninput = () => {
    shown = STEP;
    draw();
  };
  S.viewSubs.push(
    onSnapshot(
      C('sales'),
      (s) => {
        all = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => enteredAt(a) - enteredAt(b) || a.id.localeCompare(b.id));
        draw();
      },
      (e) => toast(friendly(e), true),
    ),
  );
}
